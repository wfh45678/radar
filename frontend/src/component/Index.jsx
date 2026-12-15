import React, { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { Dropdown } from 'antd';
import { AppstoreOutlined, LineChartOutlined, ApiOutlined, RobotOutlined, LogoutOutlined, UserOutlined, KeyOutlined, StarOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import './Index.less';
import { FetchUtil } from './utils/fetchUtil';
import ChangePasswordModal from './common/ChangePasswordModal';
import LangSwitch from './common/LangSwitch';
import ThemeSwitch from './common/ThemeSwitch';
import Brand from './common/Brand';

const sections = [
  { title: 'scenarios', path: 'scenarioList', icon: <AppstoreOutlined />, pages: ['scenario', 'field', 'feature', 'strategy', 'datalist', 'datalistRecord', 'ruleList', 'strategyDetail', 'historyRecordList'] },
  { title: 'reports', path: 'report', icon: <LineChartOutlined />, pages: ['event', 'graph', 'rule', 'ruleid', 'dashboard', 'health', 'anomaly', 'watch', 'backtest', 'label-effect'] },
  { title: 'plugins', path: 'plugins', icon: <ApiOutlined /> },
  { title: 'aiSetting', path: 'aiSetting', icon: <RobotOutlined /> },
];

function handleLogout() {
  FetchUtil('/user/logout', 'GET', '', () => {
    window.location.href = '#/login';
    localStorage.setItem('x-auth-token', '');
  });
}

export default function Index() {
  const { t } = useTranslation();
  const page = useLocation().pathname.split('/')[1];
  const [pwdVisible, setPwdVisible] = useState(false);
  const items = [
    { key: 'pwd', icon: <KeyOutlined />, label: t('common:frame.changePwd'), onClick: () => setPwdVisible(true) },
    { type: 'divider' },
    { key: 'logout', icon: <LogoutOutlined />, label: t('common:frame.logout'), onClick: handleLogout },
  ];
  return (
    <>
      <header className="console-header">
        <div className="console-bar ant-layout-wrapper">
          <Link className="home-link" to="/scenarioList" title={t('common:frame.home')}><Brand /></Link>
          <nav>
            {sections.map(({ title, path, icon, pages }) => (
              <Link key={path} to={`/${path}`} aria-current={page === path || pages?.includes(page) ? 'page' : undefined}>
                {icon}{t(`common:frame.${title}`)}
              </Link>
            ))}
          </nav>
          <div className="console-tools">
            <a className="tool-button source-link" href="https://gitee.com/freshday/radar" target="_blank" rel="noreferrer" title={t('common:frame.source')}><StarOutlined />Gitee</a>
            <ThemeSwitch />
            <LangSwitch />
            <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
              <button className="tool-button account" type="button" aria-label={t('common:frame.account')}><UserOutlined /></button>
            </Dropdown>
          </div>
        </div>
      </header>
      <main className="ant-layout-main"><Outlet /></main>
      <ChangePasswordModal visible={pwdVisible} onCancel={() => setPwdVisible(false)} />
    </>
  );
}
