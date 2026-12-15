import React, { useRef, useState } from 'react';
import { Alert, Button, Form, Input, Modal, Radio, message } from 'antd';
import { ApartmentOutlined, BlockOutlined, PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { FetchUtil } from '../../utils/fetchUtil';
import './AddScenario.less';

const policies = [
    { value: 'FAIL_CLOSED', key: 'failClosed' },
    { value: 'FAIL_OPEN', key: 'failOpen' },
];

export default function AddScenario({ tData, reload, openLibrary }) {
    const { t } = useTranslation('scenario', { keyPrefix: 'add' });
    const [form] = Form.useForm();
    const nameInput = useRef(null);
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const policy = Form.useWatch('degradePolicy', form);

    async function createScenario({ label, degradePolicy }) {
        if (saving) return;
        const payload = {
            label: label.trim(), degradePolicy,
            scenarioName: '', entityName: '', entryName: '', referenceDate: '',
        };
        setSaving(true);
        try {
            await FetchUtil('/scenario', 'PUT', JSON.stringify(payload), () => {
                message.success(t('msg.success'));
                setOpen(false);
                reload();
            });
        } finally {
            setSaving(false);
        }
    }

    return (
        <>
            <Button icon={<PlusOutlined />} onClick={() => setOpen(true)} type="primary">{t('action.open')}</Button>
            <Modal
                className="create-scenario" centered width={536} destroyOnHidden
                title={<span className="create-heading"><BlockOutlined />{t('title')}</span>}
                open={open} onCancel={() => setOpen(false)} onOk={form.submit}
                afterOpenChange={visible => { if (visible) nameInput.current?.focus(); }}
                okText={t('action.create')} confirmLoading={saving}
                closable={!saving} keyboard={!saving} maskClosable={!saving}
                cancelButtonProps={{ disabled: saving }}
                footer={[
                    <Button key="template" type="link" icon={<ApartmentOutlined />} disabled={saving}
                        onClick={() => { setOpen(false); openLibrary(); }}>
                        {t('action.template')}
                    </Button>,
                    <Button key="cancel" disabled={saving}
                        onClick={() => { setOpen(false); }}>
                        {t('common:cancel')}
                    </Button>,
                    <Button key="ok" type="primary" loading={saving}
                        onClick={form.submit}>
                        {t('action.create')}
                    </Button>,
                ]}
            >
                <Form form={form} layout="vertical" preserve={false} disabled={saving}
                    initialValues={{ degradePolicy: 'FAIL_CLOSED' }} onFinish={createScenario}
                    onFinishFailed={() => nameInput.current?.focus()}>
                    <Form.Item name="label" label={t('form.scenarioName')} validateFirst validateTrigger="onBlur"
                        rules={[
                            // Only require a name on submit. Users may choose the policy first.
                            { required: true, whitespace: true, validateTrigger: [], message: t('validate.label.required') },
                            { transform: value => value?.trim(), pattern: /^[\u4e00-\u9fa5 \w]{2,20}$/, message: t('validate.label.pattern') },
                            { validator: (_, value) => value && tData.some(row => row.label === value.trim())
                                ? Promise.reject(new Error(t('msg.duplicate'))) : Promise.resolve() },
                        ]}>
                        <Input ref={nameInput} name="label" autoComplete="off" size="large" showCount maxLength={20}
                            placeholder={t('form.placeholder')} />
                    </Form.Item>
                    <Form.Item name="degradePolicy" label={t('form.degradePolicy')} className="policy-field">
                        <Radio.Group className="policy-options" aria-label={t('form.degradePolicy')}>
                            {policies.map(({ value, key }) => (
                                <Radio key={value} value={value} className="policy-choice">
                                    <span className="policy-title">{t(`option.${key}`)}<code>{value}</code></span>
                                    <span className="policy-detail">{t(`tip.${key}`)}</span>
                                </Radio>
                            ))}
                        </Radio.Group>
                    </Form.Item>
                    {policy === 'FAIL_OPEN' && <Alert type="warning" showIcon message={t('tip.degradeOpenHelp')} />}
                </Form>
            </Modal>
        </>
    );
}
