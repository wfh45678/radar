import React from 'react';
import { useTranslation } from 'react-i18next';

/**
 * 导入/模板创建结果展示（v3.4 抽公共）：新场景 id + 告警列表。
 * 供 ImportScenario 与 TemplateLibrary 两弹窗共用。
 */
export default function ImportResultContent({ id, warnings }) {
  const { t } = useTranslation();
  return (
    <div>
      <p>{t('scenario:result.intro', { id })}</p>
      {warnings && warnings.length > 0 ? (
        <>
          <p style={{ color: 'var(--warning)' }}>{t('scenario:result.warnings', { n: warnings.length })}</p>
          <ul style={{ textAlign: 'left', paddingLeft: 20 }}>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
