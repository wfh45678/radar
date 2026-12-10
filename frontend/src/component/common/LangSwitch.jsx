import React from 'react';
import { GlobalOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { changeLang } from '../../i18n';

/**
 * 语言切换入口（plan-v6.4 T1）：顶栏与登录页各一处。
 * 交互：地球图标（装饰，无独立点击效果）+「目标语言」胶囊徽章——中文界面显示 EN
 * （点击切英文），英文界面显示 CN（点击切回中文）；整块一个点击目标。
 * useTranslation 订阅语言变化，徽章自动换向。
 */
export default function LangSwitch(props) {
    const { i18n } = useTranslation();
    const cur = i18n.language === 'en' ? 'en' : 'zh';
    const next = cur === 'zh' ? 'en' : 'zh';
    return (
        <a
            onClick={() => changeLang(next)}
            title={next === 'en' ? 'Switch to English' : '切换到中文'}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                cursor: 'pointer',
                userSelect: 'none',
                ...props.style
            }}
        >
            <GlobalOutlined style={{ marginRight: 10, color: '#1677ff', fontSize: 15 }} />
            <span style={{
                padding: '0 9px',
                border: '1px solid #1677ff',
                borderRadius: 12,
                color: '#1677ff',
                fontWeight: 'bold',
                fontSize: 13,
                lineHeight: '20px'
            }}>
                {next === 'en' ? 'EN' : 'CN'}
            </span>
        </a>
    );
}
