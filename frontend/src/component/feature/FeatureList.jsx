import React from 'react';
import {Form, Row, Col, Input, Button, Table, Tooltip, Popconfirm, message, Switch, Tag} from 'antd';
import {withTranslation} from 'react-i18next';
import {withParams} from '../utils/routerUtil';
import { Link } from 'react-router';
const FormItem = Form.Item;

import {FetchUtil} from '../utils/fetchUtil';
import {trim} from '../utils/validateUtil';
import {featureTypeOf, FEATURE_STAGES} from './featureTypes';

import FeatureModal from './modal/FeatureModal';

/**
 * 特征工程统一列表页（v4.1）：ENRICH/AGGREGATE/DERIVED/RATIO 四类特征的
 * 新建（类型选择）/编辑（按类型弹窗）/启停/排序/删除。
 */
class FeatureList extends React.Component {
    constructor(props) {
        super(props);

        this.state = {
            label: '',
            type: '',
            tData: [],
            loading: true,
            model: null
        };

        FetchUtil('/scenario/' + this.props.params.id, 'GET', '',
            (data) => {
                this.setState({model: data.data.model});
            });
    }

    fetchTableData = () => {
        this.setState({loading: true});
        var param = {};
        param.pageNo = 1;
        param.pageSize = 1000;
        param.scenarioId = this.props.params.id;
        param.label = this.state.label;
        FetchUtil('/feature', 'POST', JSON.stringify(param),
            (data) => {
                this.setState({
                    loading: false,
                    tData: data.data.page.list
                });
            });
    }

    componentDidMount() {
        this.fetchTableData();
    }

    handleChange = (e) => {
        var name = e.target.name;
        var value = e.target.value;
        var state = this.state;
        state[name] = trim(value);
        this.setState(state);
    }

    deleteFeature = (id) => {
        const { t } = this.props;
        FetchUtil('/feature', 'DELETE', '[' + id + ']',
            (data) => {
                message.info(t('feature:list.deleteOk'));
                this.fetchTableData();
            });
    }

    changeStatus = (id, checked) => {
        const { t } = this.props;
        FetchUtil('/feature/' + (checked ? 'enable/' : 'disable/') + id, 'POST', '',
            (data) => {
                message.info(checked ? t('feature:list.enabledOk') : t('feature:list.disabledOk'));
                this.fetchTableData();
            });
    }

    render() {
        const { t } = this.props;
        const columns = [
            {
                title: t('feature:list.col.index'),
                dataIndex: 'id',
                render: (t, r, i) => i + 1
            },
            {
                title: t('feature:list.col.name'),
                dataIndex: 'label'
            }, {
                title: t('feature:list.col.identifier'),
                dataIndex: 'featureName'
            }, {
                title: t('feature:list.col.type'),
                dataIndex: 'type',
                render: (v) => {
                    const x = featureTypeOf(v);
                    return <Tag color={x.color}>{t('feature:type.' + x.value, {defaultValue: x.value})}</Tag>;
                }
            }, {
                title: t('feature:list.col.stage'),
                dataIndex: 'type',
                render: (v) => FEATURE_STAGES[v] ? t('feature:stage.' + FEATURE_STAGES[v]) : '-'
            }, {
                title: t('feature:list.col.order'),
                dataIndex: 'orderNo',
                width: 70
            }, {
                title: t('feature:list.col.comment'),
                dataIndex: 'comment'
            }, {
                title: t('feature:list.col.handle'),
                dataIndex: 'handle',
                render: (v, r) => (
                    <span>
                        <FeatureModal scenarioId={this.props.params.id} row={r} reload={this.fetchTableData}/>
                        <span className="ant-divider"></span>
                        <Popconfirm placement="bottomRight" title={t('feature:list.deleteConfirm')}
                            onConfirm={this.deleteFeature.bind(this, r.id)}>
                            <Tooltip title={t('feature:list.delete')}><a style={{color: 'var(--danger)'}}>{t('feature:list.delete')}</a></Tooltip>
                        </Popconfirm>
                        <span className="ant-divider"></span>
                        <Switch checkedChildren={t('feature:list.on')} unCheckedChildren={t('feature:list.off')} checked={r.status > 0}
                            onChange={this.changeStatus.bind(this, r.id)}/>
                    </span>
                )
            }];

        return (
            <div className="ant-layout-content">
                <div id="header">
                    <Form layout="inline">
                        <FormItem label={t('feature:list.nameLabel')}>
                            <Input value={this.state.label} name="label" onChange={this.handleChange}/>
                        </FormItem>
                        {' '}
                        <Button type="primary" onClick={() => {
                            this.setState({label: ''}, () => this.fetchTableData());
                        }}>{t('feature:list.search')}</Button>
                        {' '}
                        <FeatureModal scenarioId={this.props.params.id} reload={this.fetchTableData}/>
                        {' '}
                        <Tooltip title={t('feature:list.referenceTip')}>
                            <a style={{color: 'var(--muted)'}}>{t('feature:list.reference')}</a>
                        </Tooltip>
                    </Form>
                </div>

                <div id="table">
                    <Table dataSource={this.state.tData}
                        columns={columns}
                        size="middle"
                        pagination={false}
                        loading={this.state.loading}
                        rowKey={record => record.id}/>
                </div>
            </div>
        );
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层，业务 HOC（withParams）在外
export default withParams(withTranslation()(FeatureList));
