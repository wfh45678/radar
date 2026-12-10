import React from 'react';
import {Breadcrumb, Button, Table, Tag, Tooltip, Upload, Switch, Popconfirm, message} from 'antd';
import {ReloadOutlined, UploadOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';

import {FetchUtil} from '../utils/fetchUtil';

/**
 * 插件管理（v3.1）：上传外置插件 jar / 启停 / 删除 / 手动重载 / 执行统计快照。
 * 后端：/services/v1/plugins（生命周期）+ 引擎插件配置随列表返回。
 */
class PluginManagement extends React.Component {

    constructor(props) {
        super(props);
        this.state = {
            plugins: [],
            config: {},
            loading: true,
            uploading: false
        };
        this.fetchList();
    }

    fetchList = () => {
        this.setState({loading: true});
        FetchUtil('/plugins', 'GET', '',
            (data) => {
                this.setState({
                    plugins: data.data.plugins || [],
                    config: data.data.config || {},
                    loading: false
                });
            },
            () => this.setState({loading: false}));
    };

    handleUpload = (file) => {
        const {t} = this.props;
        this.setState({uploading: true});
        const formData = new FormData();
        formData.append('file', file);
        // FetchUtil 只发 JSON，multipart 在此单独走 fetch（带同样的鉴权头）
        fetch('/services/v1/plugins', {
            method: 'POST',
            credentials: 'include',
            headers: {'x-auth-token': localStorage.getItem('x-auth-token')},
            body: formData
        }).then((res) => res.json()).then((data) => {
            this.setState({uploading: false});
            if (data.success) {
                const keys = (data.data && data.data.upload && data.data.upload.keys) || [];
                message.success(keys.length ? t('plugin:upload.successWithKeys', {msg: data.msg, keys: keys.join(', ')}) : data.msg);
                this.fetchList();
            } else {
                message.error(data.msg || t('plugin:upload.failed'));
            }
        }).catch((e) => {
            this.setState({uploading: false});
            message.error(t('plugin:upload.failedWithReason', {reason: e.message}));
        });
        return false; // 阻止 antd 默认上传行为
    };

    handleToggle = (record, enabled) => {
        const {t} = this.props;
        FetchUtil('/plugins/' + encodeURIComponent(record.key) + '/enabled?enabled=' + enabled, 'PUT', '',
            () => {
                message.success(enabled ? t('plugin:toggle.enabled') : t('plugin:toggle.disabled'));
                this.fetchList();
            });
    };

    handleDelete = (record) => {
        const {t} = this.props;
        FetchUtil('/plugins/' + encodeURIComponent(record.key), 'DELETE', '',
            (data) => {
                message.success(data.msg || t('plugin:delete.success'));
                this.fetchList();
            });
    };

    handleReload = () => {
        const {t} = this.props;
        FetchUtil('/plugins/reload', 'POST', '',
            (data) => {
                const registered = (data.data && data.data.registered) || [];
                message.success(t('plugin:reload.success', {n: registered.length}));
                this.fetchList();
            });
    };

    renderSource = (source) => {
        const {t} = this.props;
        if (source === 'EXTERNAL') {
            return <Tag color="green">{t('plugin:source.external')}</Tag>;
        }
        if (source === 'BUILTIN_V2') {
            return <Tag color="orange">{t('plugin:source.builtinV2')}</Tag>;
        }
        return <Tag color="blue">{t('plugin:source.builtin')}</Tag>;
    };

    render() {
        const {t} = this.props;
        const hotReload = this.state.config.hotReload !== false;
        const columns = [
            {
                title: t('plugin:column.key'), dataIndex: 'key', key: 'key',
                sorter: (a, b) => a.key.localeCompare(b.key)
            },
            {title: t('plugin:column.desc'), dataIndex: 'desc', key: 'desc'},
            {
                title: t('plugin:column.version'), dataIndex: 'version', key: 'version',
                render: (v) => v ? <Tag>{v}</Tag> : <span style={{color: '#ccc'}}>-</span>
            },
            {
                title: t('plugin:column.provider'), dataIndex: 'provider', key: 'provider',
                render: (v) => v || <span style={{color: '#ccc'}}>-</span>
            },
            {
                title: t('plugin:column.source'), dataIndex: 'source', key: 'source', width: 90,
                render: (s) => this.renderSource(s)
            },
            {
                title: t('plugin:column.jarFile'), dataIndex: 'jarFile', key: 'jarFile',
                render: (v) => v || <span style={{color: '#ccc'}}>-</span>
            },
            {
                title: t('plugin:column.enabled'), dataIndex: 'enabled', key: 'enabled', width: 80,
                render: (enabled, record) => (
                    <Switch checked={!!enabled} size="small"
                        onChange={(v) => this.handleToggle(record, v)} />
                )
            },
            {
                title: t('plugin:column.metrics'), dataIndex: 'metrics', key: 'metrics',
                render: (m) => {
                    if (!m) {
                        return '-';
                    }
                    return (
                        <span>
                            {t('plugin:metrics.summary', {success: m.success || 0, fail: m.fail || 0})}
                            {m.notFound ? <Tooltip title={t('plugin:metrics.notFoundTip')}><Tag color="red">{t('plugin:metrics.missing', {n: m.notFound})}</Tag></Tooltip> : null}
                            {m.count ? <span style={{color: '#888'}}>{t('plugin:metrics.avg', {n: Math.round(m.avgMillis)})}</span> : null}
                        </span>
                    );
                }
            },
            {
                title: t('plugin:column.action'), key: 'action', width: 90,
                render: (_, record) => (
                    record.source === 'EXTERNAL'
                        ? (
                            <Popconfirm title={t('plugin:delete.confirm', {key: record.key})}
                                onConfirm={() => this.handleDelete(record)}>
                                <a style={{color: '#f5222d'}}>{t('plugin:action.delete')}</a>
                            </Popconfirm>
                        )
                        : <span style={{color: '#ccc'}}>-</span>
                )
            }
        ];

        return (
            <div className="ant-layout-wrapper">
                <div className="ant-layout-breadcrumb">
                    <Breadcrumb items={[t('plugin:breadcrumb.home'), t('plugin:breadcrumb.title')]}/>
                </div>
                <div className="ant-layout-container">
                    <div style={{marginBottom: 12}}>
                        <Upload beforeUpload={this.handleUpload} showUploadList={false}
                            accept=".jar" disabled={this.state.uploading}>
                            <Button type="primary" icon={<UploadOutlined/>} loading={this.state.uploading}>
                                {t('plugin:upload.button')}
                            </Button>
                        </Upload>
                        <Button icon={<ReloadOutlined/>} style={{marginLeft: 8}}
                            onClick={this.handleReload}>
                            {t('plugin:reload.button')}
                        </Button>
                        <Tooltip title={hotReload
                            ? t('plugin:reload.hotOnTip')
                            : t('plugin:reload.hotOffTip')}>
                            <Tag color={hotReload ? 'green' : 'orange'} style={{marginLeft: 8, cursor: 'default'}}>
                                {hotReload ? t('plugin:reload.hotOn') : t('plugin:reload.hotOff')}
                            </Tag>
                        </Tooltip>
                        <span style={{color: '#999', marginLeft: 8}}>
                            {t('plugin:dir.label', {dir: this.state.config.pluginsDir || '-'})}
                        </span>
                    </div>
                    <Table columns={columns} rowKey="key" size="middle"
                        dataSource={this.state.plugins}
                        loading={this.state.loading}
                        pagination={false}/>
                </div>
            </div>
        );
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层
export default withTranslation()(PluginManagement);
