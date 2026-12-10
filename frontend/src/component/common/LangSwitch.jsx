import React from 'react';
import { Dropdown } from 'antd';
import { GlobalOutlined, CheckOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { changeLang } from '../../i18n';

/**
 * 语言切换入口（plan-v6.4 T1）：顶栏与登录页各一处。
 * 语言菜单项用母语名（中文/English）在两种语言下都按母语展示，无需翻译。
 */
const LANGS = ['zh', 'en'];

export default function LangSwitch(props) {
    const { t, i18n } = useTranslation();
    const cur = i18n.language === 'en' ? 'en' : 'zh';
    const items = LANGS.map((lang) => ({
        key: lang,
        label: (
            <span>
                {cur === lang && <CheckOutlined style={{ marginRight: 6 }} />}
                {t(`common:lang.${lang}`)}
            </span>
        ),
        onClick: () => changeLang(lang)
    }));
    return (
        <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
            <a onClick={(e) => e.preventDefault()} title={t('common:lang.switch')} style={props.style}>
                <GlobalOutlined style={{ fontSize: 16 }} />
            </a>
        </Dropdown>
    );
}
