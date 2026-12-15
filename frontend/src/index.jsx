import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashRouter, RouterProvider, Navigate, Outlet, useParams } from 'react-router';
import { Spin } from 'antd';
import { AppearanceProvider } from './appearance';
import zhCN from 'antd/locale/zh_CN';
import enUS from 'antd/locale/en_US';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';

import './i18n';

function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="ibox">
      <div className="ibox-content">
        <div style={{ width: 450, margin: '200px auto', fontSize: 26 }}>{t('common:notFound')}</div>
      </div>
    </div>
  );
}

function Welcome() {
  const { t } = useTranslation();
  return (
    <div className="ibox">
      <div className="ibox-content">
        <h2>{t('common:welcome')}</h2>
      </div>
    </div>
  );
}

import StrategyList from './component/strategy/StrategyList';
import Datalist from './component/datalist/Datalist';
import DatalistRecord from './component/datalist/DatalistRecord';
import Field from './component/field/Field';
import ScenarioList from './component/scenario/ScenarioList';
import Scenario from './component/scenario/Scenario';
import FeatureList from './component/feature/FeatureList';
import RuleList from './component/strategy/RuleList';
import HistoryRecordList from './component/strategy/HistoryRecordList';
import StrategyDetail from './component/strategy/StrategyDetail';

import Report from './component/report/Report';
import ListEvent from './component/report/ListEvent';
import ListRule from './component/report/ListRule';
import DashBoard from './component/report/dashboard';
import ConfigCenter from './component/config/ConfigCenter';
import PluginManagement from './component/plugin/PluginManagement';
import AiSetting from './component/ai/AiSetting';
import RulesHealthCheck from './component/report/RulesHealthCheck';
import AnomalyAnalysis from './component/report/AnomalyAnalysis';
import DistributionWatch from './component/report/DistributionWatch';
import Backtest from './component/report/Backtest';
import LabelEffect from './component/report/LabelEffect';

import Index from './component/Index';
import Login from './component/Login';

import './main.less';

// Keep the chart renderer off the login and scenario management pages.
const RuleGraph = React.lazy(() => import('./component/report/RuleGraph'));

function App() {
  return <Outlet />;
}

// /scenario/:id 默认跳转：等价原 IndexRedirect to="/field/:id"（复用同一个 id）
function ScenarioIndexRedirect() {
  const { id } = useParams();
  return <Navigate to={`/field/${id}`} replace />;
}

// URL 结构与 2022 版（react-router 3 绝对 path，扁平 URL）保持一致：
// #/scenarioList、#/field/:id、#/event、#/ruleid/:scenarioId/:ruleId/:strategyName 等。
// Index / Scenario / Report 是嵌套的 pathless layout route，仅承担组件层级，不往 URL 加前缀。
const router = createHashRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <Navigate to="/login" replace /> },
      { path: 'welcome', element: <Welcome /> },
      { path: 'login', element: <Login /> },
      {
        element: <Index />,
        children: [
          { path: 'scenarioList', element: <ScenarioList /> },
          { path: 'scenario/:id', element: <ScenarioIndexRedirect /> },
          {
            // 场景工作区框架（原 rr3 中 /scenario/:id 的布局父组件）
            element: <Scenario />,
            children: [
              { path: 'field/:id', element: <Field /> },
              { path: 'strategy/:id', element: <StrategyList /> },
              { path: 'datalist/:id', element: <Datalist /> },
              { path: 'datalistRecord/:id/:datalistId', element: <DatalistRecord /> },
              { path: 'feature/:id', element: <FeatureList /> },
              { path: 'ruleList/:id/:strategyId', element: <RuleList /> },
              { path: 'strategyDetail/:id/:strategyId', element: <StrategyDetail /> },
              { path: 'historyRecordList/:id/:strategyId/:ruleId', element: <HistoryRecordList /> },
            ],
          },
          { path: 'report', element: <Navigate to="/event" replace /> },
          {
            // 报表工作区框架（向子页注入场景选择等 props，见 Report 的 Outlet context）
            element: <Report />,
            children: [
              { path: 'event', element: <ListEvent /> },
              { path: 'graph', element: <React.Suspense fallback={<Spin />}><RuleGraph /></React.Suspense> },
              { path: 'rule', element: <ListRule /> },
              { path: 'ruleid/:scenarioId/:ruleId/:strategyName', element: <ListEvent /> },
              { path: 'dashboard', element: <DashBoard /> },
              { path: 'health', element: <RulesHealthCheck /> },
              { path: 'anomaly', element: <AnomalyAnalysis /> },
              { path: 'watch', element: <DistributionWatch /> },
              { path: 'backtest', element: <Backtest /> },
              { path: 'label-effect', element: <LabelEffect /> },
            ],
          },
          { path: 'config', element: <ConfigCenter /> },
          { path: 'plugins', element: <PluginManagement /> },
          { path: 'aiSetting', element: <AiSetting /> },
        ],
      },
      { path: '*', element: <Index />, children: [{ index: true, element: <NotFound /> }] },
    ],
  },
]);

// antd locale / dayjs locale 随语言状态联动：useTranslation 订阅 languageChanged，
// 切语言时整树重渲染（未迁移组件文案为硬编码中文，不受影响）。
const ANTD_LOCALES = { zh: zhCN, en: enUS };
const DAYJS_LOCALES = { zh: 'zh-cn', en: 'en' }; // en 为 dayjs 内置默认 locale，无需 import

function Root() {
  const { i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'zh';
  useEffect(() => {
    dayjs.locale(DAYJS_LOCALES[lang]);
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = `Radar · ${i18n.t('common:app.title')}`;
  }, [lang]);
  return (
    <AppearanceProvider locale={ANTD_LOCALES[lang]}>
      <RouterProvider router={router} />
    </AppearanceProvider>
  );
}

createRoot(document.getElementById('react-content')).render(<Root />);
