package com.cloudvault.service;

import com.cloudvault.config.StorageProperties;
import com.cloudvault.api.CloudVaultDtos.DashboardDto;
import com.cloudvault.api.CloudVaultDtos.FileDto;
import com.cloudvault.api.CloudVaultDtos.StorageHealthDto;
import com.cloudvault.api.CloudVaultDtos.StorageLocation;
import com.cloudvault.api.CloudVaultDtos.StorageNodeDto;
import com.cloudvault.api.CloudVaultDtos.UploadActivityDto;
import com.cloudvault.model.StoredFile;
import com.cloudvault.model.UploadActivity;
import com.cloudvault.repo.StoredFileRepository;
import com.cloudvault.repo.UploadActivityRepository;
import jakarta.annotation.PostConstruct;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class CloudStorageService {
    private final StoredFileRepository repository;
    private final UploadActivityRepository activityRepository;
    private final StorageProperties properties;
    private final Map<String, UploadSession> sessions = new ConcurrentHashMap<>();
    private Path primaryRoot;
    private Path replicaRoot;

    public CloudStorageService(StoredFileRepository repository, UploadActivityRepository activityRepository,
                               StorageProperties properties) {
        this.repository = repository;
        this.activityRepository = activityRepository;
        this.properties = properties;
    }

    @PostConstruct
    void initialize() throws IOException {
        primaryRoot = Paths.get(properties.getStorage().getPrimary()).toAbsolutePath().normalize();
        replicaRoot = Paths.get(properties.getStorage().getReplica()).toAbsolutePath().normalize();
        Files.createDirectories(primaryRoot);
        Files.createDirectories(replicaRoot);
        for (StoredFile file : repository.findAll()) {
            if (!activityRepository.existsByFileId(file.getId())) {
                activityRepository.save(new UploadActivity(UUID.randomUUID().toString(), file.getId(),
                        file.getFileName(), file.getSize(), file.getCreatedAt(), false, replicaCount(file)));
            }
        }
    }

    public Map<String, Object> createUpload(String fileName, String contentType, long size) {
        if (fileName == null || fileName.isBlank() || fileName.contains("/") || fileName.contains("\\"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid file name");
        if (size < 0 || size > properties.getMaxFileSizeBytes())
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "File exceeds configured size limit");
        String id = UUID.randomUUID().toString();
        sessions.put(id, new UploadSession(id, fileName, safeContentType(contentType), size));
        return Map.of("uploadId", id, "chunkSizeBytes", 5 * 1024 * 1024);
    }

    public Map<String, Object> saveChunk(String uploadId, int index, MultipartFile chunk) throws IOException {
        UploadSession session = requireSession(uploadId);
        if (index < 0 || index > 10000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid chunk index");
        Path dir = uploadDir(uploadId);
        Files.createDirectories(dir);
        Path target = dir.resolve(index + ".part").normalize();
        if (!target.startsWith(dir)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid chunk path");
        try (InputStream in = chunk.getInputStream()) { Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING); }
        session.getReceived().add(index);
        return Map.of("uploadId", uploadId, "chunkIndex", index, "receivedChunks", session.getReceived().size());
    }

    public StoredFile complete(String uploadId) throws IOException {
        UploadSession session = requireSession(uploadId);
        if (session.getExpectedSize() > 0 && session.getReceived().isEmpty())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No chunks uploaded");
        List<Integer> indexes = new ArrayList<>(session.getReceived());
        Collections.sort(indexes);
        Path assembled = uploadDir(uploadId).resolve("assembled.tmp");
        long written = 0;
        try (OutputStream out = Files.newOutputStream(assembled, StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING)) {
            for (int i = 0; i < indexes.size(); i++) {
                if (indexes.get(i) != i) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Missing chunk " + i);
                Path part = uploadDir(uploadId).resolve(i + ".part");
                try (InputStream in = Files.newInputStream(part)) {
                    byte[] buffer = new byte[64 * 1024]; int n;
                    while ((n = in.read(buffer)) != -1) { out.write(buffer, 0, n); written += n; }
                }
            }
        }
        if (written != session.getExpectedSize()) {
            Files.deleteIfExists(assembled);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Uploaded size does not match declared size");
        }
        String id = UUID.randomUUID().toString();
        String safeName = id + ".blob";
        Path primary = primaryRoot.resolve(safeName);
        Path replica = replicaRoot.resolve(safeName);
        Files.copy(assembled, primary, StandardCopyOption.REPLACE_EXISTING);
        try {
            Files.copy(primary, replica, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            Files.deleteIfExists(primary);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Replica write failed; upload was not committed");
        }
        String hash = sha256(primary);
        if (!hash.equals(sha256(replica))) {
            Files.deleteIfExists(primary);
            Files.deleteIfExists(replica);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Replica checksum verification failed");
        }
        StoredFile stored = new StoredFile(id, session.getFileName(), session.getContentType(),
                written, hash, primary.toString(), replica.toString());
        try {
            StoredFile saved = repository.save(stored);
            try {
                activityRepository.save(new UploadActivity(UUID.randomUUID().toString(), saved.getId(),
                        saved.getFileName(), saved.getSize(), saved.getCreatedAt(), true, replicaCount(saved)));
            } catch (RuntimeException e) {
                repository.delete(saved);
                throw e;
            }
            deleteSession(uploadId);
            return saved;
        } catch (RuntimeException e) {
            Files.deleteIfExists(primary); Files.deleteIfExists(replica);
            throw e;
        }
    }

    public ResourceFile download(String id) throws IOException {
        StoredFile file = repository.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found"));
        Path primary = Paths.get(file.getPrimaryPath());
        Path replica = Paths.get(file.getReplicaPath());
        Path selected = Files.exists(primary) ? primary : replica;
        if (!Files.exists(selected)) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "No healthy replica available");
        return new ResourceFile(file, selected);
    }

    public void delete(String id) throws IOException {
        StoredFile file = repository.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found"));
        repository.delete(file);
        Files.deleteIfExists(Paths.get(file.getPrimaryPath()));
        Files.deleteIfExists(Paths.get(file.getReplicaPath()));
    }

    public List<StoredFile> list(String query) {
        return query == null || query.isBlank()
                ? repository.findTop100ByOrderByCreatedAtDesc()
                : repository.findTop100ByFileNameContainingIgnoreCaseOrderByCreatedAtDesc(query.trim());
    }

    public StoredFile getFile(String id) {
        return repository.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found"));
    }

    public List<UploadActivityDto> activity(String query) {
        List<UploadActivity> entries = query == null || query.isBlank()
                ? activityRepository.findTop500ByOrderByCompletedAtDesc()
                : activityRepository.findTop500ByFileNameContainingIgnoreCaseOrderByCompletedAtDesc(query.trim());
        return entries.stream().map(entry -> new UploadActivityDto(
                entry.getId(), entry.getFileId(), entry.getFileName(), entry.getSize(),
                entry.getCompletedAt(), "COMPLETED",
                entry.isChecksumVerified() ? "VERIFIED" : "UNVERIFIED", entry.getReplicas())).toList();
    }

    public DashboardDto dashboard() {
        List<StoredFile> files = repository.findAll();
        long totalBytes = files.stream().mapToLong(StoredFile::getSize).sum();
        long fullyReplicated = files.stream().filter(file -> replicaCount(file) == 2).count();
        long checksumsRecorded = files.stream()
                .filter(file -> file.getSha256() != null && !file.getSha256().isBlank()).count();
        List<FileDto> recentFiles = repository.findTop100ByOrderByCreatedAtDesc().stream()
                .limit(5).map(this::toFileDto).toList();
        List<UploadActivityDto> recentActivity = activityRepository.findTop5ByOrderByCompletedAtDesc()
                .stream().map(entry -> new UploadActivityDto(
                        entry.getId(), entry.getFileId(), entry.getFileName(), entry.getSize(),
                        entry.getCompletedAt(), "COMPLETED",
                        entry.isChecksumVerified() ? "VERIFIED" : "UNVERIFIED", entry.getReplicas())).toList();
        return new DashboardDto(files.size(), totalBytes, fullyReplicated, checksumsRecorded,
                recentFiles, recentActivity);
    }

    public FileDto fileDetails(String id) {
        return toFileDto(getFile(id));
    }

    public StorageHealthDto storageHealth() {
        List<StoredFile> files = repository.findAll();
        long totalBytes = files.stream().mapToLong(StoredFile::getSize).sum();
        long fullyReplicated = files.stream().filter(file -> replicaCount(file) == 2).count();
        StorageNodeDto primary = storageNode("primary", "Primary storage", primaryRoot, files, true);
        StorageNodeDto replica = storageNode("replica", "Replica storage", replicaRoot, files, false);
        boolean nodesHealthy = "HEALTHY".equals(primary.status()) && "HEALTHY".equals(replica.status());
        String replicationStatus = nodesHealthy && fullyReplicated == files.size() ? "HEALTHY" : "DEGRADED";
        return new StorageHealthDto(files.size(), totalBytes, fullyReplicated, replicationStatus,
                java.time.Instant.now(), true,
                "Both storage locations are Docker-backed volumes on this host; they are not independent physical servers.",
                primary, replica);
    }

    public FileDto toFileDto(StoredFile file) {
        boolean primaryAvailable = Files.isRegularFile(Paths.get(file.getPrimaryPath()));
        boolean replicaAvailable = Files.isRegularFile(Paths.get(file.getReplicaPath()));
        return new FileDto(file.getId(), file.getFileName(), file.getContentType(), file.getSize(),
                file.getSha256(), file.getCreatedAt(), (primaryAvailable ? 1 : 0) + (replicaAvailable ? 1 : 0),
                new StorageLocation("Primary volume", file.getPrimaryPath(), primaryAvailable),
                new StorageLocation("Replica volume", file.getReplicaPath(), replicaAvailable));
    }

    private int replicaCount(StoredFile file) {
        return (Files.isRegularFile(Paths.get(file.getPrimaryPath())) ? 1 : 0)
                + (Files.isRegularFile(Paths.get(file.getReplicaPath())) ? 1 : 0);
    }

    private StorageNodeDto storageNode(String id, String label, Path root,
                                       List<StoredFile> files, boolean primary) {
        long fileCount = files.stream().filter(file -> Files.isRegularFile(
                Paths.get(primary ? file.getPrimaryPath() : file.getReplicaPath()))).count();
        try {
            if (!Files.isDirectory(root) || !Files.isReadable(root) || !Files.isWritable(root)) {
                return new StorageNodeDto(id, label, root.toString(), "UNAVAILABLE",
                        null, null, null, fileCount, "Storage path is not accessible");
            }
            FileStore store = Files.getFileStore(root);
            long capacity = store.getTotalSpace();
            long free = store.getUsableSpace();
            return new StorageNodeDto(id, label, root.toString(), "HEALTHY",
                    capacity, Math.max(0, capacity - free), free, fileCount,
                    "Path is readable and writable");
        } catch (IOException e) {
            return new StorageNodeDto(id, label, root.toString(), "UNAVAILABLE",
                    null, null, null, fileCount, "Storage metrics are unavailable");
        }
    }

    public UploadSession getSession(String id) { return requireSession(id); }

    private UploadSession requireSession(String id) {
        UploadSession session = sessions.get(id);
        if (session == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Upload session not found or expired");
        return session;
    }
    private Path uploadDir(String id) { return Paths.get("./data/uploads").toAbsolutePath().normalize().resolve(id); }
    private void deleteSession(String id) throws IOException {
        sessions.remove(id);
        Path dir = uploadDir(id);
        if (Files.exists(dir)) try (var walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(p -> { try { Files.deleteIfExists(p); } catch (IOException ignored) {} });
        }
    }
    private String safeContentType(String value) { return value == null || value.isBlank() ? "application/octet-stream" : value; }
    private String sha256(Path path) throws IOException {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (InputStream in = Files.newInputStream(path)) {
                byte[] buffer = new byte[64 * 1024]; int n;
                while ((n = in.read(buffer)) != -1) digest.update(buffer, 0, n);
            }
            return HexFormat.of().formatHex(digest.digest());
        } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    public record ResourceFile(StoredFile metadata, Path path) {}
}
