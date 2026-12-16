package com.cloudvault.repo;

import com.cloudvault.model.UploadActivity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface UploadActivityRepository extends JpaRepository<UploadActivity, String> {
    boolean existsByFileId(String fileId);
    List<UploadActivity> findTop500ByOrderByCompletedAtDesc();
    List<UploadActivity> findTop500ByFileNameContainingIgnoreCaseOrderByCompletedAtDesc(String query);
    List<UploadActivity> findTop5ByOrderByCompletedAtDesc();
}
