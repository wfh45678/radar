package com.pgmmers.radar.test;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.FileOutputStream;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.jar.JarEntry;
import java.util.jar.JarOutputStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 插件管理上传校验的 SPI 声明检查（回归：v4.1 契约迁移漏改——
 * 校验还在找 v3 的 com.radar.plugin.api.Plugin SPI，导致 4.0 FeatureProcessor
 * 契约 jar 管理页上传必被拒，而加载侧 ServiceLoader 早已用 FeatureProcessor）。
 * 用 ZipOutputStream 构造最小 jar 结构验证 scanJar 的三种分支。
 */
class PluginAdminSpiValidationTest {

    private static final String SPI_40 =
            "META-INF/services/com.radar.plugin.api.FeatureProcessor";
    private static final String SPI_V3 =
            "META-INF/services/com.radar.plugin.api.Plugin";

    @TempDir
    Path tempDir;

    private Set<String> scan(File jar) throws Exception {
        Object service = new com.pgmmers.radar.service.impl.engine.plugin.PluginAdminService(
                new io.micrometer.core.instrument.simple.SimpleMeterRegistry());
        Method method = service.getClass().getDeclaredMethod("scanJar", File.class);
        method.setAccessible(true);
        try {
            @SuppressWarnings("unchecked")
            Set<String> keys = (Set<String>) method.invoke(service, jar);
            return keys;
        } catch (java.lang.reflect.InvocationTargetException e) {
            if (e.getCause() instanceof RuntimeException) {
                throw (RuntimeException) e.getCause();
            }
            throw e;
        }
    }

    @SafeVarargs
    private File jarWith(Map.Entry<String, String>... entries) throws Exception {
        File jar = tempDir.resolve("test-" + System.nanoTime() + ".jar").toFile();
        try (JarOutputStream out = new JarOutputStream(new FileOutputStream(jar))) {
            for (Map.Entry<String, String> entry : entries) {
                out.putNextEntry(new JarEntry(entry.getKey()));
                if (entry.getValue() != null) {
                    out.write(entry.getValue().getBytes(StandardCharsets.UTF_8));
                }
                out.closeEntry();
            }
        }
        return jar;
    }

    @Test
    void shouldAcceptFeatureProcessorSpi() throws Exception {
        File jar = jarWith(
                Map.entry(SPI_40, "com.example.SomeProcessor\n"));
        // SPI 合法即通过（类不存在被静默跳过，key 集合为空由上层注册逻辑兜底）
        assertEquals(new HashSet<>(), scan(jar));
    }

    @Test
    void shouldRejectLegacyV3SpiWithUpgradeHint() throws Exception {
        File jar = jarWith(Map.entry(SPI_V3, "com.example.OldPlugin\n"));
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> scan(jar));
        assertTrue(e.getMessage().contains("v3 Plugin 契约"));
        assertTrue(e.getMessage().contains(SPI_40));
    }

    @Test
    void shouldRejectJarWithoutSpi() throws Exception {
        File jar = jarWith(Map.entry("com/example/Dummy.class", ""));
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> scan(jar));
        assertTrue(e.getMessage().contains("缺少 SPI 声明 " + SPI_40));
    }
}
