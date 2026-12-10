import React from 'react';
import {withTranslation} from 'react-i18next';
import {Modal, Table, Tag, Typography} from 'antd';
import {FetchUtil} from '../utils/fetchUtil';
import {strategyTypeOf} from './strategyTypes';

/**
 * 策略定义变更历史弹窗（v4.0）：展示 engine_strategy_history 快照（评分卡/决策树）。
 * 规则集的历史走原有规则修改历史页面。
 */
class DefinitionHistoryModal extends React.Component{

    constructor(props){
        super(props);
        this.state={
            list:[],
            loading:false
        }
    }

    componentDidMount(){
        this.fetchHistory();
    }

    fetchHistory=()=>{
        this.setState({loading:true});
        FetchUtil('/strategy/history/'+this.props.strategyId,'GET','',
            (data) => {
                this.setState({
                    list:data.data.list||[],
                    loading:false
                });
            },()=>{
                this.setState({loading:false});
            });
    }

    render(){
        const { t } = this.props;
        const columns=[
            {
                title:t('strategy:definitionHistory.col.time'), dataIndex:'updateTime', width:170,
                render:(v)=>v?(new Date(v).toLocaleString()):''
            },
            {
                title:t('strategy:definitionHistory.col.operator'), dataIndex:'merchantCode', width:120,
                render:(v)=>v||'-'
            },
            {
                title:t('strategy:definitionHistory.col.type'), dataIndex:'type', width:110,
                render:(v)=>{const x=strategyTypeOf(v);return <Tag color={x.color}>{t('strategy:type.'+x.value)}</Tag>;}
            }
        ];
        return (
            <Modal title={t('strategy:definitionHistory.title')} open={this.props.open} onCancel={this.props.onClose}
                footer={null} width={860}>
                <Table size="small" rowKey="id" columns={columns} loading={this.state.loading}
                    dataSource={this.state.list} pagination={false}
                    expandable={{
                        expandedRowRender: (record) => (
                            <Typography.Paragraph code copyable style={{whiteSpace:'pre-wrap',maxHeight:260,overflow:'auto',margin:0}}>
                                {record.definition?JSON.stringify(record.definition,null,2):t('strategy:definitionHistory.empty')}
                            </Typography.Paragraph>
                        )
                    }}/>
            </Modal>
        );
    }
}

// 范式：withTranslation 包最内层
export default withTranslation()(DefinitionHistoryModal);
