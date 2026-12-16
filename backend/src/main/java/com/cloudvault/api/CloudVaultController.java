
package com.cloudvault.api;

import com.cloudvault.model.StoredFile;
import com.cloudvault.api.CloudVaultDtos.DashboardDto;
import com.cloudvault.api.CloudVaultDtos.FileDto;
import com.cloudvault.api.CloudVaultDtos.StorageHealthDto;
import com.cloudvault.api.CloudVaultDtos.UploadActivityDto;
import com.cloudvault.service.CloudStorageService;
import com.cloudvault.service.CloudStorageService.ResourceFile;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.util.*;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:15173",
    "http://127.0.0.1:15173",
    "https://cloudvault-frontend-beryl.vercel.app"
})
public class CloudVaultController {

    private final CloudStorageService storage;

    public CloudVaultController(CloudStorageService storage) {
        this.storage = storage;
    }

    public record CreateUploadRequest(
        @NotBlank String fileName,
        String contentType,
        @PositiveOrZero long size
    ) {}

    @PostMapping("/uploads")
    public Map<String, Object> createUpload(
            @RequestBody CreateUploadRequest request) {
        return storage.createUpload(
            request.fileName(),
            request.contentType(),
            request.size()
        );
    }

    @PutMapping(
        value = "/uploads/{uploadId}/chunks/{index}",
        consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public Map<String, Object> uploadChunk(
            @PathVariable String uploadId,
            @PathVariable int index,
            @RequestPart("chunk") MultipartFile chunk
    ) throws IOException {
        return storage.saveChunk(uploadId, index, chunk);
    }

    @PostMapping("/uploads/{uploadId}/complete")
    public FileDto complete(
            @PathVariable String uploadId) throws IOException {
        return storage.toFileDto(storage.complete(uploadId));
    }

    @GetMapping("/files")
    public List<FileDto> list(
            @RequestParam(required = false) String query) {
        return storage.list(query)
            .stream()
            .map(storage::toFileDto)
            .toList();
    }

    @GetMapping("/files/{id}")
    public FileDto details(@PathVariable String id) {
        return storage.fileDetails(id);
    }

    @GetMapping("/dashboard")
    public DashboardDto dashboard() {
        return storage.dashboard();
    }

    @GetMapping("/storage/health")
    public StorageHealthDto storageHealth() {
        return storage.storageHealth();
    }

    @GetMapping("/activity")
    public List<UploadActivityDto> activity(
            @RequestParam(required = false) String query) {
        return storage.activity(query);
    }

    @GetMapping("/files/{id}/download")
    public ResponseEntity<InputStreamResource> download(
            @PathVariable String id) throws IOException {

        ResourceFile resource = storage.download(id);
        StoredFile f = resource.metadata();

        String disposition = ContentDisposition.attachment()
            .filename(f.getFileName())
            .build()
            .toString();

        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(f.getContentType()))
            .contentLength(f.getSize())
            .header(HttpHeaders.CONTENT_DISPOSITION, disposition)
            .header("X-Content-SHA256", f.getSha256())
            .body(new InputStreamResource(
                Files.newInputStream(resource.path())
            ));
    }

    @DeleteMapping("/files/{id}")
    public ResponseEntity<Void> delete(
            @PathVariable String id) throws IOException {
        storage.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
            "status", "UP",
            "service", "CloudVault API"
        );
    }
}
