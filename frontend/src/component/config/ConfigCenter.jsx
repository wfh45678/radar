import React from 'react';
import {Card, Row, Col} from 'antd';
import {Link} from 'react-router';
import {useTranslation} from 'react-i18next';

export default function ConfigCenter() {
    const { t } = useTranslation();
    return (
        <div className="ant-layout-wrapper">
            <div className="page-heading"><h1>{t('common:config.breadcrumb.title')}</h1></div>
            <Row gutter={[16, 16]}>
                <Col xs={24} md={12}>
                    <Card title={t('common:config.datalist.title')}>
                        <p>{t('common:config.datalist.desc')}</p>
                        <Link to="/datalist/1">{t('common:config.enter')}</Link>
                    </Card>
                </Col>
                <Col xs={24} md={12}>
                    <Card title={t('common:config.todo.title')}>
                        <p>{t('common:config.todo.desc')}</p>
                    </Card>
                </Col>
            </Row>
        </div>
    );
}
