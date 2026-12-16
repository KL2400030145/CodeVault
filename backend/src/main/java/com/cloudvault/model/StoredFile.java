package com.cloudvault.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "stored_files", indexes = {
    @Index(name = "idx_stored_file_name", columnList = "file_name"),
    @Index(name = "idx_stored_file_created", columnList = "created_at")
})
public class StoredFile {
    @Id
    private String id;
    @Column(name = "file_name", nullable = false, length = 512)
    private String fileName;
    @Column(name = "content_type", nullable = false, length = 255)
    private String contentType;
    @Column(nullable = false)
    private long size;
    @Column(name = "sha256", nullable = false, length = 64)
    private String sha256;
    @Column(name = "primary_path", nullable = false, length = 1024)
    private String primaryPath;
    @Column(name = "replica_path", nullable = false, length = 1024)
    private String replicaPath;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected StoredFile() {}
    public StoredFile(String id, String fileName, String contentType, long size, String sha256,
                      String primaryPath, String replicaPath) {
        this.id = id; this.fileName = fileName; this.contentType = contentType;
        this.size = size; this.sha256 = sha256; this.primaryPath = primaryPath;
        this.replicaPath = replicaPath; this.createdAt = Instant.now();
    }
    public String getId() { return id; }
    public String getFileName() { return fileName; }
    public String getContentType() { return contentType; }
    public long getSize() { return size; }
    public String getSha256() { return sha256; }
    public String getPrimaryPath() { return primaryPath; }
    public String getReplicaPath() { return replicaPath; }
    public Instant getCreatedAt() { return createdAt; }
}
