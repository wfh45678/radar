import React from 'react';

import {withTranslation} from 'react-i18next';
import {Form, Input, InputNumber, Breadcrumb, Row, Col, Card, Select, Button, Cascader, Tooltip, message, Modal} from 'antd';
import {PlusOutlined} from '@ant-design/icons';

const FormItem = Form.Item;

import ComplexCondition from '../common/ComplexCondition';

class HistoryRecord extends React.Component{

    constructor(props){
        super(props);

        this.state={
            height:40
        }
    }

    slideDown=()=>{
        if(this.state.height=="auto"){
            return;
        }
        let height = this.refs.content1.offsetHeight+this.refs.content2.offsetHeight+40;
        if(this.state.height<height){
            this.setState({
                height:this.state.height+15
            },()=>{
                setTimeout(this.slideDown,1);
            })
        }else{
            this.setState({
                height:"auto"
            })
            this.refs.content.className = 'up'
        }
    }

    slideUp=()=>{
        let height = this.refs.content1.offsetHeight+this.refs.content2.offsetHeight+40;
        if(this.state.height=="auto"){
            this.state.height=height;
        }
        if(this.state.height>55){
            this.setState({
                height:this.state.height-15
            },()=>{
                setTimeout(this.slideUp,1);
            })
        }
        else{
            this.setState({
                height:40
            })
            this.refs.content.className = 'down'
        }
    }

    handleClick=()=>{
        if(this.refs.content.className === 'down'){
            this.slideDown();
        }
        if(this.refs.content.className === 'up'){
            this.slideUp();
        }
    }

    render(){
        const { t } = this.props;
        const formItemLayout = {
            labelCol: { span: 4 },
            wrapperCol: { span: 18 },
        };

        let abstractionList=[];
        if(this.props.fieldList.length>0){
            abstractionList=(this.props.fieldList.filter(x=>x.value=='features')[0]||{children:[]}).children;
        }

        const ruleHistory=this.props.ruleHistory;

        return (
            <div ref="content" className="down" style={{border:'1px solid var(--line)',borderRadius:'5px',padding:'10px',height:this.state.height,overflow:'hidden'}}>
                <div style={{padding:'0 0 20px 20px',cursor:'pointer'}} onClick={this.handleClick}>{t('strategy:historyRecord.modifiedBy', {user: ruleHistory.userCode})}</div>
                <div ref="content1" style={{width:750}}>
                    <Form>
                        <FormItem required={true} {...formItemLayout} label={t('strategy:historyRecord.form.label')}>
                            <Row>
                                <Col span={20}>
                                    <Input type="text" name="label" value={ruleHistory.label} readOnly/>
                                </Col>
                            </Row>
                        </FormItem>

                        <FormItem required={true} {...formItemLayout} label={t('strategy:historyRecord.form.initScore')}>
                            <Row>
                                <Col span={4}>
                                    <InputNumber name="initScore" value={ruleHistory.initScore} readOnly/>
                                </Col>
                            </Row>
                        </FormItem>

                        <FormItem required={true} {...formItemLayout} label={t('strategy:historyRecord.form.baseNum')}>
                            <Row>
                                <Col span={4}>
                                    <InputNumber name="baseNum" value={ruleHistory.baseNum} readOnly/>
                                </Col>
                            </Row>
                        </FormItem>

                        <FormItem {...formItemLayout} label={t('strategy:historyRecord.form.operator')}>
                            <Select value={ruleHistory.operator} readOnly options={[{label:t('strategy:historyRecord.operator.NONE'), value:'NONE'}, {label:t('strategy:historyRecord.operator.ADD'), value:'ADD'}, {label:t('strategy:historyRecord.operator.DEC'), value:'DEC'}, {label:t('strategy:historyRecord.operator.MUL'), value:'MUL'}, {label:t('strategy:historyRecord.operator.DIV'), value:'DIV'}]}/>
                        </FormItem>

                        <FormItem {...formItemLayout} label={t('strategy:historyRecord.form.featureName')}>
                            <Select value={ruleHistory.featureName} readOnly options={[...abstractionList==undefined?null:abstractionList.map(x=>({label:x.label, value:x.value}))]}/>
                        </FormItem>

                        <FormItem required={true} {...formItemLayout} label={t('strategy:historyRecord.form.rate')}>
                            <Row>
                                <Col span={4}>
                                    <InputNumber name="rate" value={ruleHistory.rate} readOnly/>
                                </Col>
                            </Row>
                        </FormItem>
                    </Form>
                </div>
                <div ref="content2">
                    <div>
                        <Tooltip title={t('strategy:historyRecord.condition.add')} onClick={this.handleAddCondition}><span className="addRule"><PlusOutlined />&nbsp;{t('strategy:historyRecord.condition.add')}</span></Tooltip>
                    </div>
                    <ComplexCondition readOnly fieldList={this.props.fieldList} dataList={this.props.dataList} condition={ruleHistory.ruleDefinition==undefined?null:JSON.parse(ruleHistory.ruleDefinition)} changeParentCondition={()=>{}} index={0}/>
                </div>
            </div>
        );
    }
}

// 范式：withTranslation 包最内层
export default withTranslation()(HistoryRecord);