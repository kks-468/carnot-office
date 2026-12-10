package kr.carnot.office.file;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import kr.carnot.office.security.CurrentUser;
import org.springframework.http.ContentDisposition;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** 첨부 올리기 POST /api/files · 받기 GET /api/files/{id} */
@RestController
public class FileController {
    private final FileService files;

    public FileController(FileService files) {
        this.files = files;
    }

    @PostMapping("/api/files")
    public FileService.Meta upload(@AuthenticationPrincipal CurrentUser u, @RequestParam("file") MultipartFile f,
                                   @RequestParam(value = "proj", required = false) String proj) throws IOException {
        return files.put(u, f.getOriginalFilename(), f.getContentType(), f.getBytes(), proj);
    }

    /** 이미지·PDF만 브라우저에서 바로 열고, 나머지는 내려받기로 보내요 (올린 HTML이 우리 주소에서 실행되지 않게). */
    @GetMapping("/api/files/{id}")
    public ResponseEntity<byte[]> download(@AuthenticationPrincipal CurrentUser u, @PathVariable String id) {
        var b = files.get(u, id);
        var cd = (b.inline() ? ContentDisposition.inline() : ContentDisposition.attachment()).filename(b.name(), StandardCharsets.UTF_8).build();
        return ResponseEntity.ok()
            .contentType(b.inline() ? MediaType.parseMediaType(b.type()) : MediaType.APPLICATION_OCTET_STREAM)
            .header("Content-Disposition", cd.toString())
            .header("X-Content-Type-Options", "nosniff")
            .header("Content-Security-Policy", b.inline() ? "default-src 'none'; img-src 'self'; object-src 'self'" : "sandbox; default-src 'none'")
            .header("Cache-Control", "private, max-age=86400, immutable")
            .body(b.data());
    }
}
