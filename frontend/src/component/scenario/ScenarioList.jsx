import React from 'react';
import {Button,Empty,Input,Table,Tooltip,Popconfirm,message,Modal} from 'antd';
import { Link } from 'react-router';
import {withTranslation} from 'react-i18next';
import {SearchOutlined, EyeOutlined, BlockOutlined, ArrowRightOutlined, RadarChartOutlined} from '@ant-design/icons';

import AddScenario from './modal/AddScenario';
import EditScenario from './modal/EditScenario';
import StaticField from './modal/StaticField';
import CopyScenario from './modal/CopyScenario';
import ImportScenario from './modal/ImportScenario';
import TemplateLibrary from './modal/TemplateLibrary';

import './Scenario.less';

import {FetchUtil} from '../utils/fetchUtil';

const statusKeys = ['pending', 'active', 'inactive'];

class ScenarioList extends React.Component{
    library = React.createRef();
    state = { scenarioName: '', status: 'all', tData: [], loading: true };

    fetchTableData = () => {
        this.setState({loading:true});
        // Keep the full list available for duplicate checks in the edit dialogs.
        FetchUtil('/scenario', 'POST', JSON.stringify({pageNo:1, pageSize:1000}), data => {
            this.setState({loading:false, tData:data.data.page.list});
        });
    }

    componentDidMount() {
        this.fetchTableData();
    }

    deleteModel=(id)=>{
        const { t } = this.props;
        FetchUtil('/scenario/','DELETE','['+id+']',
            (data) => {
                if(data.success){
                    message.success(t('scenario:list.msg.deleted'));
                }
                else{
                    message.error(data.msg);
                }
                this.fetchTableData();
            })
    }

    // 导出策略包（v3.2）：blob 下载（带鉴权头，Content-Disposition 同源可读）
    exportModel=(r)=>{
        const { t } = this.props;
        fetch('/services/v1/scenario/export/' + r.id, {
            method: 'GET',
            credentials: 'include',
            headers: {'x-auth-token': localStorage.getItem('x-auth-token')}
        }).then((res) => {
            if(!res.ok){
                message.error(t('scenario:list.msg.exportFailedNoService'));
                return null;
            }
            const disposition = res.headers.get('content-disposition') || '';
            let filename = 'radar-model-' + r.id + '.json';
            const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/);
            if(utf8Match){
                filename = decodeURIComponent(utf8Match[1]);
            }
            return res.blob().then((blob)=>({blob, filename}));
        }).then((payload) => {
            if(!payload){ return; }
            const url = URL.createObjectURL(payload.blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = payload.filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            message.success(t('scenario:list.msg.exportSuccess'));
        }).catch((e) => {
            message.error(t('scenario:list.msg.exportFailed', {msg: e.message}));
        });
    }

    render(){
        const { t } = this.props;
        const { tData, scenarioName, status, loading } = this.state;
        const query = scenarioName.trim().toLowerCase();
        const matches = tData.filter(row => (row.label || '').toLowerCase().includes(query));
        const rows = status === 'all' ? matches : matches.filter(row => statusKeys[row.status] === status);
        const counts = {all:matches.length, active:0, inactive:0, pending:0};
        matches.forEach(row => {
            const key = statusKeys[row.status];
            if (key) counts[key]++;
        });
        const columns = [
            {
                title: t('scenario:list.column.index'), dataIndex: 'id', width: 68, align: 'center', className: 'scenario-index',
                render: (_, row, i) => i + 1,
            },
            {
                title: t('scenario:list.column.scenarioName'), dataIndex: 'label', className: 'scenario-name',
                render: (label, row) => <div><BlockOutlined />{row.entityName ? <Link to={`/field/${row.id}`}>{label}</Link> : label}</div>,
            },
            {
                title: t('scenario:list.status.title'), dataIndex: 'status', className: 'scenario-state',
                render: value => statusKeys[value] ? <span className={`status-dot ${statusKeys[value]}`}>{t(`scenario:list.status.${statusKeys[value]}`)}</span> : '—',
            },
            ...[['entityName', 'entityName'], ['entryName', 'eventId'], ['referenceDate', 'eventTime']].map(([dataIndex, label]) => ({
                title: t(`scenario:list.column.${label}`), dataIndex, className: 'scenario-field',
                render: value => <><span className="field-label">{t(`scenario:list.column.${label}`)}</span>{value || '—'}</>,
            })),
            {
                title: t('scenario:list.column.uniqueKey'), dataIndex: 'guid', className: 'scenario-key',
                render: guid => <button className="text-action" type="button" onClick={() => Modal.info({
                    title: t('scenario:list.guid.title'), content: `guid: ${guid}`,
                })}><EyeOutlined /> {t('scenario:list.column.view')}</button>,
            },
            {
                title: t('scenario:list.column.actions'), key: 'actions', className: 'scenario-actions',
                render: (_, row) => <div>
                    {row.entityName ? <Link className="enter-scenario" to={`/field/${row.id}`}>{t('scenario:list.action.enter')} <ArrowRightOutlined /></Link>
                        : <StaticField row={row} reload={this.fetchTableData} />}
                    <EditScenario tData={tData} row={row} reload={this.fetchTableData} />
                    {row.entityName && <CopyScenario tData={tData} row={row} reload={this.fetchTableData} />}
                    <Tooltip title={t('scenario:list.action.exportTip')}>
                        <button type="button" className="text-action" onClick={() => this.exportModel(row)}>{t('scenario:list.action.export')}</button>
                    </Tooltip>
                    <Popconfirm placement="bottomRight" title={t('scenario:list.delete.confirm')} onConfirm={() => this.deleteModel(row.id)}>
                        <button type="button" className="text-action danger">{t('scenario:list.action.delete')}</button>
                    </Popconfirm>
                </div>,
            },
        ];

        return (
            <div className="ant-layout-wrapper scenario-list">
                <div className="page-heading">
                    <h1>{t('common:frame.scenarios')}</h1>
                    <div className="page-actions">
                        <TemplateLibrary ref={this.library} reload={this.fetchTableData} />
                        <ImportScenario reload={this.fetchTableData} />
                        <AddScenario tData={tData} reload={this.fetchTableData} openLibrary={() => this.library.current.showModal()} />
                    </div>
                </div>
                <section className="ant-layout-container">
                    <div className="scenario-toolbar">
                        <div role="group" aria-label={t('scenario:list.status.title')} className="status-filter">
                            {Object.keys(counts).map(key => <button key={key} type="button" aria-pressed={status === key}
                                onClick={() => this.setState({status:key})}>
                                {t(`scenario:list.status.${key}`)} <span>{counts[key]}</span>
                            </button>)}
                        </div>
                        <Input prefix={<SearchOutlined />} allowClear value={scenarioName} name="scenarioName"
                            placeholder={t('scenario:list.search')} aria-label={t('scenario:list.search')}
                            onChange={e => this.setState({scenarioName:e.target.value})} />
                    </div>
                    <div id="table">
                        <Table dataSource={rows} columns={columns} size="middle" pagination={false} loading={loading} rowKey="id"
                            locale={{emptyText: loading ? null : <Empty
                                image={<div className="scenario-empty">{tData.length ? <SearchOutlined /> : <RadarChartOutlined />}</div>}
                                description={t(tData.length ? 'scenario:list.noMatch' : 'scenario:list.empty')}>
                                {tData.length > 0 && <Button onClick={() => this.setState({scenarioName:'', status:'all'})}>{t('scenario:list.clear')}</Button>}
                            </Empty>}} />
                    </div>
                </section>
            </div>
        );
    }
}

export default withTranslation()(ScenarioList);
