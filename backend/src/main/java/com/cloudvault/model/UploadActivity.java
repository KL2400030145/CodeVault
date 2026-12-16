package com.cloudvault.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "upload_activity", indexes = {
        @Index(name = "idx_upload_activity_completed", columnList = "completed_at"),
        @Index(name = "idx_upload_activity_name", columnList = "file_name")
})
public class UploadActivity {
    @Id
    private String id;

    @Column(name = "file_id", nullable = false, length = 36)
    private String fileId;

    @Column(name = "file_name", nullable = false, length = 512)
    private String fileName;

    @Column(nullable = false)
    private long size;

    @Column(name = "completed_at", nullable = false)
    private Instant completedAt;

    @Column(name = "checksum_verified", nullable = false)
    private boolean checksumVerified;

    @Column(nullable = false)
    private int replicas;

    protected UploadActivity() {}

    public UploadActivity(String id, String fileId, String fileName, long size, Instant completedAt,
                          boolean checksumVerified, int replicas) {
        this.id = id;
        this.fileId = fileId;
        this.fileName = fileName;
        this.size = size;
        this.completedAt = completedAt;
        this.checksumVerified = checksumVerified;
        this.replicas = replicas;
    }

    public String getId() { return id; }
    public String getFileId() { return fileId; }
    public String getFileName() { return fileName; }
    public long getSize() { return size; }
    public Instant getCompletedAt() { return completedAt; }
    public boolean isChecksumVerified() { return checksumVerified; }
    public int getReplicas() { return replicas; }
}
