package com.cloudvault.api;

import java.time.Instant;
import java.util.List;

public final class CloudVaultDtos {
    private CloudVaultDtos() {}

    public record StorageLocation(String label, String path, boolean available) {}

    public record FileDto(
            String id,
            String fileName,
            String contentType,
            long size,
            String sha256,
            Instant createdAt,
            int replicas,
            StorageLocation primaryStorage,
            StorageLocation replicaStorage) {}

    public record UploadActivityDto(
            String id,
            String fileId,
            String fileName,
            long size,
            Instant completedAt,
            String status,
            String checksumStatus,
            int replicas) {}

    public record DashboardDto(
            long totalFiles,
            long totalBytes,
            long fullyReplicatedFiles,
            long checksumsRecorded,
            List<FileDto> recentFiles,
            List<UploadActivityDto> recentActivity) {}

    public record StorageNodeDto(
            String id,
            String label,
            String path,
            String status,
            Long capacityBytes,
            Long usedBytes,
            Long freeBytes,
            long fileCount,
            String detail) {}

    public record StorageHealthDto(
            long totalFiles,
            long totalBytes,
            long fullyReplicatedFiles,
            String replicationStatus,
            Instant lastHealthCheck,
            boolean sameHost,
            String topologyNote,
            StorageNodeDto primary,
            StorageNodeDto replica) {}
}
