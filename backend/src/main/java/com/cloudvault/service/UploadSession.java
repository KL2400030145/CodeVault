package com.cloudvault.service;

import java.time.Instant;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

public class UploadSession {
    private final String id;
    private final String fileName;
    private final String contentType;
    private final long expectedSize;
    private final Instant createdAt = Instant.now();
    private final Set<Integer> received = ConcurrentHashMap.newKeySet();

    public UploadSession(String id, String fileName, String contentType, long expectedSize) {
        this.id = id; this.fileName = fileName; this.contentType = contentType; this.expectedSize = expectedSize;
    }
    public String getId() { return id; }
    public String getFileName() { return fileName; }
    public String getContentType() { return contentType; }
    public long getExpectedSize() { return expectedSize; }
    public Instant getCreatedAt() { return createdAt; }
    public Set<Integer> getReceived() { return received; }
}
