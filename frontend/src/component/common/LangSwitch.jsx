import React from 'react';
import { GlobalOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { changeLang } from '../../i18n';

export default function LangSwitch() {
  const { i18n } = useTranslation();
  const next = i18n.language === 'en' ? 'zh' : 'en';
  return (
    <button type="button" className="tool-button" onClick={() => changeLang(next)}
      title={next === 'en' ? 'Switch to English' : '切换到中文'}>
      <GlobalOutlined />{next === 'en' ? 'EN' : 'CN'}
    </button>
  );
}
