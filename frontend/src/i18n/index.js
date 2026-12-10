/**
 * i18n 基建（plan-v6.4 T1）。
 *
 * - react-i18next，资源按模块拆 namespace：src/locales/{module}.zh.json / .en.json
 *   （common/report/strategy/feature/field/scenario/datalist/plugin/ai）。
 * - 文案总量 ~100KB 内，全量打包不做懒加载。
 * - 语言状态：localStorage 'radar-lang'，默认中文、不跟随浏览器（显式切换）。
 * - fallbackLng 恒为 zh：任意中间态（en 缺 key）回落中文原文，支持渐进迁移。
 * - 类组件范式：withTranslation() 包最内层（withParams/withOutletCtx 等外层），
 *   render 内 `const { t } = this.props`；key 命名 `{语义路径}.{位置}`，共用短文案放 common。
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import commonZh from '../locales/common.zh.json';
import commonEn from '../locales/common.en.json';
import reportZh from '../locales/report.zh.json';
import reportEn from '../locales/report.en.json';
import strategyZh from '../locales/strategy.zh.json';
import strategyEn from '../locales/strategy.en.json';
import featureZh from '../locales/feature.zh.json';
import featureEn from '../locales/feature.en.json';
import fieldZh from '../locales/field.zh.json';
import fieldEn from '../locales/field.en.json';
import scenarioZh from '../locales/scenario.zh.json';
import scenarioEn from '../locales/scenario.en.json';
import datalistZh from '../locales/datalist.zh.json';
import datalistEn from '../locales/datalist.en.json';
import pluginZh from '../locales/plugin.zh.json';
import pluginEn from '../locales/plugin.en.json';
import aiZh from '../locales/ai.zh.json';
import aiEn from '../locales/ai.en.json';

export const LANG_STORAGE_KEY = 'radar-lang';
export const DEFAULT_LANG = 'zh';

const resources = {
  zh: {
    common: commonZh,
    report: reportZh,
    strategy: strategyZh,
    feature: featureZh,
    field: fieldZh,
    scenario: scenarioZh,
    datalist: datalistZh,
    plugin: pluginZh,
    ai: aiZh
  },
  en: {
    common: commonEn,
    report: reportEn,
    strategy: strategyEn,
    feature: featureEn,
    field: fieldEn,
    scenario: scenarioEn,
    datalist: datalistEn,
    plugin: pluginEn,
    ai: aiEn
  }
};

// 仅认 en，其余（含 null/乱值）一律回落中文，避免 localStorage 被写脏后页面半乱码
function resolveLang() {
  return localStorage.getItem(LANG_STORAGE_KEY) === 'en' ? 'en' : DEFAULT_LANG;
}

i18n.use(initReactI18next).init({
  resources,
  lng: resolveLang(),
  fallbackLng: DEFAULT_LANG,
  defaultNS: 'common',
  // 模块 ns 缺 key 时回落 common（确定/取消/操作等共用文案只维护一份）
  fallbackNS: 'common',
  interpolation: { escapeValue: false },
  react: { useSuspense: false }
});

// 切语言：i18next 通知所有订阅组件重渲染 + localStorage 持久化。
// antd ConfigProvider / dayjs.locale 由入口 Root 组件订阅 languageChanged 联动。
export function changeLang(lang) {
  const next = lang === 'en' ? 'en' : DEFAULT_LANG;
  return i18n.changeLanguage(next).then(() => {
    localStorage.setItem(LANG_STORAGE_KEY, next);
  });
}

export function currentLang() {
  return i18n.language === 'en' ? 'en' : DEFAULT_LANG;
}

export default i18n;
