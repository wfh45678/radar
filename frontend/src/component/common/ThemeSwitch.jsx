import React from 'react';
import { Dropdown } from 'antd';
import { CheckOutlined, DownOutlined, SkinOutlined, DesktopOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { themeChoices, useAppearance } from '../../appearance';

export default function ThemeSwitch() {
  const { t } = useTranslation();
  const { choice, choose, palettes } = useAppearance();
  const items = themeChoices.map(key => ({
    key,
    label: <span className="theme-option">
      {key === 'auto' ? <DesktopOutlined /> : <span className="theme-sample" style={{
        background: `linear-gradient(125deg, ${palettes[key].hero} 33%, ${palettes[key].accent} 34% 66%, ${palettes[key].beam} 67%)`,
      }} />}
      {t(`common:theme.${key}`)}
      {choice === key && <CheckOutlined className="theme-check" />}
    </span>,
  }));
  return (
    <Dropdown trigger={['click']} placement="bottomRight" menu={{ items, selectable: true, selectedKeys: [choice], onClick: e => choose(e.key) }}>
      <button type="button" className="tool-button theme-switch" aria-label={t('common:theme.title')} title={t(`common:theme.${choice}`)}>
        <SkinOutlined /><span className="tool-label">{t('common:theme.title')}</span><DownOutlined className="tool-arrow" />
      </button>
    </Dropdown>
  );
}
