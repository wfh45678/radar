package com.pgmmers.radar.test;

import com.pgmmers.radar.model.vo.ai.AiConfigVO;
import com.pgmmers.radar.model.vo.model.DataListsVO;
import com.pgmmers.radar.model.vo.model.FeatureVO;
import com.pgmmers.radar.model.vo.model.FieldVO;
import com.pgmmers.radar.service.ai.AiChatService;
import com.pgmmers.radar.service.ai.RuleDraftService;
import com.pgmmers.radar.service.ai.client.OpenAiCompatClient;
import com.pgmmers.radar.service.impl.ai.RuleDraftServiceImpl;
import com.pgmmers.radar.service.model.DataListsService;
import com.pgmmers.radar.service.model.FeatureService;
import com.pgmmers.radar.service.model.FieldService;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * L1 纯单测（v7.0 本地化）：NL 起草 JSON 解析失败自动重试一次（加强提示词），
 * 仍失败给明确引导（建议换更大模型），不让用户看到裸失败。
 */
@ExtendWith(MockitoExtension.class)
public class RuleDraftRetryTest {

    @Mock
    private AiChatService aiChatService;

    @Mock
    private FieldService fieldService;

    @Mock
    private FeatureService featureService;

    @Mock
    private DataListsService dataListsService;

    @Mock
    private MessageSource messageSource;

    @InjectMocks
    private RuleDraftServiceImpl service;

    private void stubDict() {
        lenient().when(fieldService.listField(1L)).thenReturn(List.of(new FieldVO()));
        lenient().when(featureService.listFeature(1L)).thenReturn(List.of(new FeatureVO()));
        lenient().when(dataListsService.listDataLists(eq(1L), any())).thenReturn(List.of(new DataListsVO()));
        lenient().when(aiChatService.requireConfig()).thenReturn(new AiConfigVO());
    }

    @Test
    @DisplayName("首次输出无法解析 → 自动重试一次，重试输出可解析则继续校验闸门")
    public void retryOnceAfterUnparseableFirstOutput() {
        stubDict();
        when(aiChatService.chat(any(), any(), anyList()))
                .thenReturn("好的，以下是您的规则：")   // 首次：无 JSON
                .thenReturn("{\"label\":\"高频登录加分\"}"); // 重试：可解析（走字典校验）
        RuleDraftService.DraftResult result = service.draft(1L, "同一 IP 1 天内登录超过 5 次则加 30 分");
        verify(aiChatService, times(2)).chat(any(), any(), anyList());
        // 重试输出可解析 → violations 不含"无法解析"引导（走的是字典闸门校验路径）
        Assertions.assertFalse(result.violations().stream()
                .anyMatch(v -> v.contains("无法解析")), result.violations().toString());
    }

    @Test
    @DisplayName("首次输出可解析 → 不触发重试（恰好一次 chat）")
    public void noRetryWhenFirstOutputParses() {
        stubDict();
        when(aiChatService.chat(any(), any(), anyList()))
                .thenReturn("{\"label\":\"高频登录加分\"}");
        service.draft(1L, "同一 IP 1 天内登录超过 5 次则加 30 分");
        verify(aiChatService, times(1)).chat(any(), any(), anyList());
    }

    @Test
    @DisplayName("重试后仍无法解析 → 明确引导文案（建议换模型），不再裸报错")
    public void giveUpGuidanceAfterFailedRetry() {
        stubDict();
        when(aiChatService.chat(any(), any(), anyList()))
                .thenReturn("还是不行")
                .thenReturn("依旧没有 JSON");
        lenient().when(messageSource.getMessage(eq("admin.ai.draft.unparseable"),
                        any(), eq(LocaleContextHolder.getLocale())))
                .thenReturn("模型输出无法解析为规则草稿（已自动重试仍未通过）——建议更换参数更大或 JSON 能力更强的模型后重试");
        RuleDraftService.DraftResult result = service.draft(1L, "同一 IP 1 天内登录超过 5 次则加 30 分");
        Assertions.assertFalse(result.success());
        Assertions.assertNull(result.draft());
        Assertions.assertEquals(1, result.violations().size());
        Assertions.assertTrue(result.violations().get(0).contains("模型"), result.violations().toString());
        verify(aiChatService, times(2)).chat(any(), any(), anyList());
    }

    @Test
    @DisplayName("重试提示词包含强化 JSON 指令（RETRY_SUFFIX 只在第二次出现）")
    public void retryPromptReinforced() {
        stubDict();
        List<OpenAiCompatClient.ChatMessage>[] captured =
                new List[]{null, null};
        when(aiChatService.chat(any(), any(), anyList()))
                .thenAnswer(inv -> {
                    int idx = captured[0] == null ? 0 : 1;
                    captured[idx] = inv.getArgument(2);
                    return idx == 0 ? "无 JSON" : "{\"label\":\"r\"}";
                });
        service.draft(1L, "描述");
        Assertions.assertFalse(captured[0].toString().contains("上一次的输出"));
        Assertions.assertTrue(captured[1].toString().contains("第一个字符必须是 {"));
    }
}
