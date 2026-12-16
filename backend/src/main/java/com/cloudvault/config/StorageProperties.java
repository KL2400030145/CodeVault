package com.cloudvault.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "cloudvault")
public class StorageProperties {
    private Storage storage = new Storage();
    private long maxFileSizeBytes = 524288000L;

    public Storage getStorage() { return storage; }
    public void setStorage(Storage storage) { this.storage = storage; }
    public long getMaxFileSizeBytes() { return maxFileSizeBytes; }
    public void setMaxFileSizeBytes(long value) { this.maxFileSizeBytes = value; }

    public static class Storage {
        private String primary = "./data/storage-a";
        private String replica = "./data/storage-b";
        public String getPrimary() { return primary; }
        public void setPrimary(String primary) { this.primary = primary; }
        public String getReplica() { return replica; }
        public void setReplica(String replica) { this.replica = replica; }
    }
}
