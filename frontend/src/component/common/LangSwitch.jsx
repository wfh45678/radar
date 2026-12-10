import React from 'react';
import { useTranslation } from 'react-i18next';
import { changeLang } from '../../i18n';

/**
 * 语言切换入口（plan-v6.4 T1）：顶栏与登录页各一处。
 * 交互：显示「目标语言」的紧凑徽章——中文界面显示 EN（点击切英文），
 * 英文界面显示 CN（点击切回中文）。useTranslation 订阅语言变化，徽章自动换向。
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
                display: 'inline-block',
                padding: '1px 9px',
                border: '1px solid #1677ff',
                borderRadius: 12,
                color: '#1677ff',
                fontWeight: 'bold',
                fontSize: 13,
                lineHeight: '20px',
                cursor: 'pointer',
                userSelect: 'none',
                ...props.style
            }}
        >
            {next === 'en' ? 'EN' : 'CN'}
        </a>
    );
}
