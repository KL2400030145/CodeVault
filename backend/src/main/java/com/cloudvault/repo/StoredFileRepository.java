package com.cloudvault.repo;

import com.cloudvault.model.StoredFile;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface StoredFileRepository extends JpaRepository<StoredFile, String> {
    List<StoredFile> findTop100ByFileNameContainingIgnoreCaseOrderByCreatedAtDesc(String query);
    List<StoredFile> findTop100ByOrderByCreatedAtDesc();
}
