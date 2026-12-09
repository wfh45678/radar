package com.pgmmers.radar.service.impl.data;

import com.pgmmers.radar.model.vo.data.MobileInfoVO;
import com.pgmmers.radar.service.data.MobileInfoService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import jakarta.annotation.PostConstruct;
import java.nio.charset.Charset;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;


/**
 * 手机号段信息：启动时从外部 CSV（mobile.info.path）全量加载进内存 Map，O(1) 查询。
 *
 * <p>CSV 每行 5 列：号段前7位,省,市,卡类型,区号。号段不在库内时返回 null
 * （旧实现经失效第三方 API 回填的通路已清理移除——数据静态、按量计费场景
 * 请改用商业实时查询插件，范本见 samples/radar-plugin-commercial-demo）。</p>
 */
@Service
public class MobileInfoServiceImpl implements MobileInfoService {

    public static Logger logger = LoggerFactory.getLogger(MobileInfoServiceImpl.class);

    private static Map<String, MobileInfoVO> mobileMap = new HashMap<>();

    @Value("${mobile.info.path}")
    private String mobileInfoFilePath;

    @PostConstruct
    public void init() {
        logger.info("mobile info loading...");
        Long begin = System.currentTimeMillis();
        int count = 0;
        try {
            Path p = FileSystems.getDefault().getPath(mobileInfoFilePath);
            List<String> lines = Files.readAllLines(p, Charset.forName("UTF-8"));
            List<MobileInfoVO> mobileInfoVOList = lines.stream().map(line -> {
                String[] info = line.split(",");
                MobileInfoVO mobile = new MobileInfoVO();
                if (info.length == 5) {
                    mobile.setMobile(info[0]);
                    mobile.setProvince(info[1]);
                    mobile.setCity(info[2]);
                    mobile.setSupplier(info[3]);
                    mobile.setRegionCode(info[4]);
                }
                return mobile;
            }).collect(Collectors.toList());
            for (MobileInfoVO mobileInfoVO : mobileInfoVOList) {
                mobileMap.put(mobileInfoVO.getMobile(), mobileInfoVO);
            }
            count = mobileInfoVOList.size();
        } catch (Throwable ex) {
            logger.error("", ex);
            throw new RuntimeException("mobile info load error");
        } finally {
            long cost = System.currentTimeMillis() - begin;
            logger.info("{}, mobile info cached, costs:{}", count, cost);
        }
    }

    @Override
    public MobileInfoVO getMobileInfoByMobile(String mobile) {
        return mobileMap.get(mobile);
    }

}
