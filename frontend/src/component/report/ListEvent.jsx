import React from 'react';
import {Form,Button,Table,Pagination,Input,Select,Modal,DatePicker,Cascader,message} from 'antd';
import {RobotOutlined} from '@ant-design/icons';
import {withTranslation,Trans} from 'react-i18next';
import {withParams, withOutletCtx} from '../utils/routerUtil';
import dayjs from 'dayjs';

const FormItem=Form.Item;
const RangePicker = DatePicker.RangePicker;

import {FetchUtil} from '../utils/fetchUtil';
import {trim} from '../utils/validateUtil';

import './ListEvent.less';

import ExportField from './modal/ExportField';
import AiExplainModal from '../ai/AiExplainModal';

class ListEvent extends React.Component{

	constructor(props){
		super(props);

		this.state={
			fieldName:'',
			fieldValue:'',
            strategyName:'',
            ruleId:'',
            risk:'',
			beginTime:dayjs().add(-3,'days'),
			endTime:dayjs(),
            rangeSelect:'-3',

			tData:[],
			loading:true,

			pageNo:1,
			rowCount:0,
			pageSize:30,

            exportDisabled:true,
            showAdvance:false,
            searchType:''
		}

        if(this.props.params.scenarioId){
            this.state.showAdvance=true;
            this.state.searchType='rule';
            this.state.strategyName=this.props.params.strategyName;
            this.state.ruleId=this.props.params.ruleId+'';
        }
	}

	 // 组装事件查询条件(查询与导出共用,不含分页)
    buildTermParam=()=>{
        let param={};
        switch(this.state.searchType){
            case '':param.fieldName='';param.fieldValue='';break;
            case 'field':
                param.fieldName=this.state.fieldName;
                param.fieldValue=this.state.fieldValue;
                break;
            case 'rule':
                param.fieldName='hitsDetail.'+this.state.strategyName+'.rule_'+this.state.ruleId+'.key';
                param.fieldValue=this.state.ruleId;
                break;
            case 'risk':
                param.fieldName='strategies.'+this.state.strategyName+'.risk';
                param.fieldValue=this.state.risk;
                break;
        }
        param.scenarioId=this.props.scenarioId;
        param.beginTime=this.state.beginTime.format('YYYY-MM-DD HH:mm:ss');
        param.endTime=this.state.endTime.format('YYYY-MM-DD HH:mm:ss');
        return param;
    }

    // 校验查询条件(查询/导出前共用)
    validateTermParam=()=>{
        const { t } = this.props;
        switch(this.state.searchType){
            case 'field':
                if(!this.state.fieldName){ return t('report:event.validate.field'); }
                if(!this.state.fieldValue){ return t('report:event.validate.fieldValue'); }
                break;
            case 'rule':
                if(!this.state.strategyName){ return t('report:event.validate.strategy'); }
                if(!this.state.ruleId){ return t('report:event.validate.rule'); }
                break;
            case 'risk':
                if(!this.state.strategyName){ return t('report:event.validate.strategy'); }
                if(!this.state.risk){ return t('report:event.validate.risk'); }
                break;
        }
        return null;
    }

	 // 获取表格数据
    fetchTableData=()=>{
        const pageSize=30;
        let errMsg=this.validateTermParam();
        if(errMsg){
            Modal.error({
                title:errMsg
            });
            return;
        }
        let param=this.buildTermParam();
        param.pageNo=this.state.pageNo;
        param.pageSize=pageSize;

        this.setState({loading:true});
        FetchUtil('/event/search','POST',JSON.stringify(param),
            (data) => {              
                this.setState({
                    tData:data.data.page.list,
                    pageNo:data.data.page.pageNum
                });
				if(data.data.page.rowCount > 9990){
					this.setState({
						rowCount:9990
					});
				}else {
					this.setState({
						rowCount:data.data.page.rowCount
					});
				}
            },
            ()=>{
                this.setState({loading:false,exportDisabled:false});
            });
    }

    componentDidMount(){
        this.fetchTableData();
        // v6.0：AI 解释入口降级判定（未配置 AI 时按钮不渲染）+ 场景 entryName（事件唯一键）
        FetchUtil('/ai/config/status','GET','',
            (data)=>{ this.setState({aiEnabled:data.data.enabled===true}); });
        if(this.props.scenarioId){
            FetchUtil('/scenario/'+this.props.scenarioId,'GET','',
                (data)=>{ this.setState({modelEntryName:(data.data.model&&data.data.model.entryName)||'eventId'}); });
        }
    }


    // 原 componentWillReceiveProps 在 React 17+ 已移除，等价迁移为 componentDidUpdate
    componentDidUpdate(prevProps){
        if(prevProps.scenarioId!=this.props.scenarioId){
            this.setState({
                fieldName:'',
                fieldValue:'',
                strategyName:'',
                ruleId:'',
                risk:'',
                pageNo:1,
                beginTime:dayjs().add(-3,'days'),
                endTime:dayjs(),
                rangeSelect:'-3',
                showAdvance:false,
                searchType:''
            },this.fetchTableData());
        }
    }

    toggleAdvance=()=>{
        this.setState({
            showAdvance:!this.state.showAdvance,
            searchType:'',
            fieldName:'',
            fieldValue:'',
            strategyName:'',
            ruleId:'',
            risk:'',
        });
    }

	handleChange=(e)=>{
        var name = e.target.name;
        var value = e.target.value;
        var state = this.state;
        state[name] = trim(value);
        state['exportDisabled']=true;
        this.setState(state);
    }

    handleSelect=(name,value)=>{
        var state = this.state;
        state[name]=value;
        state['exportDisabled']=true;
        this.setState(state);
    }

    handleCalendar=(dates,dateStrings)=>{
    	this.setState({
    		beginTime:dates[0],
    		endTime:dates[1],
            rangeSelect:'',
            exportDisabled:true
    	});
    }

	handleChangeDate=(value)=>{
		//console.log(value);
		if(value === '-1'){
			this.setState({
				beginTime:dayjs().add(value,'months'),
				endTime:dayjs()
			});
		}else {
			this.setState({
				beginTime:dayjs().add(value,'days'),
				endTime:dayjs()
			});
		}
		this.setState({
            rangeSelect:value,
            exportDisabled:true
        });
	}

    handleField=(value)=>{
    	this.setState({
    		fieldName:value.join("."),
            fieldValue:'',
            exportDisabled:true
    	})
    }

	handleSearch=()=>{
		this.fetchTableData();
        if(this.props.location.pathname.indexOf('ruleid')!=-1){
            window.location.href='/#/event';
        }
	}

	selectPage=(page)=>{
		this.setState({
            pageNo:page
        },()=>{this.fetchTableData()});
	}

	// selectedOptions 中可能存在 null（value 路径在 fieldList 中匹配不到：字段树未加载完成或字段已变更），需判空防止白屏
	displayRender = (labels, selectedOptions) => labels.map((label, i) => {
	  const option = selectedOptions && selectedOptions[i];
	  const key = (option ? option.value : label) + i;
	  if (i === labels.length - 1) {
	    return (
	      <span key={key}>
	        {label}
	      </span>
	    );
	  }
	  return <span key={key}>{label} / </span>;
	})

	showModal=(record)=>{
		const { t } = this.props;
		const hitsDetail=record.hitsDetail;
		const strategies=record.strategies;
		const columns=[{
            title: t('report:event.detail.index'),
            dataIndex: 'id',
            key:'id',
            width:50,
            render:(t,r,i)=>{
                return i+1;
            }
        },{
        	title: t('report:event.detail.hitRule'),
        	dataIndex: 'desc',
        	key: 'rule'
        },{
        	title: t('report:event.detail.score'),
        	dataIndex:'value'
        }];
		let data=[];
		for(var Key in hitsDetail){
			for(var subKey in hitsDetail[Key]){
				data.push({...hitsDetail[Key][subKey], key: data.length});
			}
		}
		const columnsStrategy=[{
			title: t('report:event.detail.index'),
			dataIndex: 'id',
			key:'id',
			width:50,
			render:(t,r,i)=>{
				return i+1;
			}
		},{
			title: t('report:event.detail.strategyName'),
			dataIndex: 'name',
		},{
			title: t('report:event.detail.score'),
			dataIndex:'score'
		},{
			title: t('report:event.detail.decision'),
			dataIndex:'risk'
		}];
		let dataStrategy=[];
        for (const [name, strategy] of Object.entries(strategies || {})) {
            const risk = ['pass', 'review', 'reject'].includes(strategy.risk)
                ? t(`report:event.risk.${strategy.risk}`) : strategy.risk;
            dataStrategy.push({...strategy, name, risk, key: name});
        }

		Modal.info({
		    title: t('report:event.detail.title'),
		    width:600,
		    content: (
				<div style={{paddingTop:20}}>
					<h3>{t('report:event.detail.hitsTitle')}</h3>
					<Table
						dataSource={data}
						columns={columns}
						size="middle"
						bordered
						pagination={false}
						loading={this.state.loading}
					/>
					<h3 style={{paddingTop:20}}>{t('report:event.detail.strategyTitle')}</h3>
					<Table
						dataSource={dataStrategy}
						columns={columnsStrategy}
						size="middle"
						bordered
						pagination={false}
						loading={this.state.loading}
					/>
					{this.state.aiEnabled
						? <Button type="primary" ghost icon={<RobotOutlined/>} style={{marginTop:16}}
							onClick={()=>this.openAiExplain(record)}>{t('report:event.detail.aiBtn')}</Button>
						: null}
				</div>
		    )
		});
	}

	/** v6.0：AI 决策解释（流式弹窗）。未配置 AI 时按钮不渲染（降级约定）。 */
	openAiExplain=(record)=>{
		const { t } = this.props;
		const raw=record&&record['__raw'];
		const entryName=(this.props.model&&this.props.model.entryName)
			||this.state.modelEntryName||'eventId';
		const reqId=raw&&raw.fields?raw.fields[entryName]:null;
		if(!reqId){
			message.warning(t('report:event.ai.noEntry', {entryName:entryName}));
			return;
		}
		this.setState({aiExplain:{open:true,url:'/ai/explain/decision/'+this.props.scenarioId,body:{reqId:reqId}}});
	}

	render(){
		const { t } = this.props;
		let columns = [
        {
            title: t('report:event.list.index'),
            dataIndex: 'id',
            key:'id',
            width:50,
            fixed:'left',
            render:(t,r,i)=>{
                return i+1;
            }
        }];


        let getChildren=(valueArr,children)=>{
        	return children.map((info)=>{
        		let va=valueArr.concat(info.value);
        		if(info.children==undefined){
        			let column={
        				title:info.label,
        				dataIndex:va.join(''),
        				key:va.join(''),
        				rowSpan:4-va.length,
        				className:'fixed-table'
        			};
                    if(this.state.model!=null&&this.state.model.referenceDate==info.value){
                        column.render=(t)=>{
                            return dayjs(parseInt(t)).format('YYYY-MM-DD HH:mm:ss');
                        }
                    }

                    return column;
        		}
        		else{        		
        			return {
        				title:info.label,
        				children:getChildren(va,info.children)
        			}
        		}
        	})
		}
		columns=columns.concat(getChildren([],this.props.fieldList));

        let dataList=[];
        this.state.tData.map((info, index)=>{
            let data={id: info.id ?? index};

        	for(var Key in info.fields){
        		data['fields'+Key]=info.fields[Key];
        	}

        	// v4.1 ES 文档键：features（老文档兼容读 preItems，列头由变量树驱动）
        	var featureSrc = info.features || info.preItems || {};
        	var featurePrefix = info.features ? 'features' : 'preItems';
        	for(var Key in featureSrc){
        		if(typeof featureSrc[Key]=='object'){
        			for(var subKey in featureSrc[Key]){
        				data[featurePrefix+Key+subKey]=featureSrc[Key][subKey];
        			}
        		}
        		else{
        			data[featurePrefix+Key]=featureSrc[Key];
        		}
        	}

        	data['hitsDetail']=info.hitsDetail;
        	data['strategies']=info.strategies;
        	data['__raw']=info; // v6.0：AI 解释需原始文档（fields.entryName 定位事件唯一键）

        	dataList.push(data);
        });

        const actList=this.props.strategyList.filter(x=>x.value==this.state.strategyName);
        let ruleList=[];
        if(actList.length!=0){
            ruleList=actList[0].children;
        }

		return (
			<div className="ant-layout-content">
                    <div id="header">
                        <Form layout="inline">
                            <FormItem label={t('report:event.filter.timeLabel')}>
								<Select popupMatchSelectWidth={false} showSearch placeholder={t('report:event.filter.rangePlaceholder')} value={this.state.rangeSelect} onChange={this.handleChangeDate} style={{width:100,marginRight:10}}
									options={[{label:t('report:event.filter.range3d'), value:'-3'},{label:t('report:event.filter.range7d'), value:'-7'},{label:t('report:event.filter.range1m'), value:'-1'}]}
								/>
                                <RangePicker allowClear={false} value={[this.state.beginTime,this.state.endTime]} showTime format="YYYY/MM/DD HH:mm:ss" onChange={this.handleCalendar} />
                            </FormItem>

                            <Button type="primary" onClick={this.handleSearch}>{t('report:event.filter.search')}</Button>
                            {' '}
                            <ExportField eventFieldList={this.props.eventFieldList} getTerm={this.buildTermParam} disabled={this.state.exportDisabled}/>
                            <a onClick={this.toggleAdvance}>{t('report:event.filter.advanced')}</a>
                        </Form>
                        {this.state.showAdvance?
                        <Form layout="inline" style={{marginTop:5}}>
                            <FormItem label={t('report:event.filter.typeLabel')}>
                                <Select popupMatchSelectWidth={false} placeholder={t('report:event.filter.rangePlaceholder')} value={this.state.searchType} onChange={this.handleSelect.bind(this,'searchType')} style={{marginRight:10}}
                                    options={[{label:t('report:event.filter.typeAll'), value:''},{label:t('report:event.filter.typeField'), value:'field'},{label:t('report:event.filter.typeRule'), value:'rule'},{label:t('report:event.filter.typeRisk'), value:'risk'}]}
                                />
                            </FormItem>
                            {this.state.searchType==''?''
                            :this.state.searchType=='field'?
                            <span>
                                <FormItem label={t('report:event.filter.fieldLabel')}>
                                    <Cascader
                                        options={this.props.fieldList}
                                        value={this.state.fieldName.split('.')}
                                        displayRender={this.displayRender}
                                        onChange={this.handleField}
                                        allowClear
                                      />
                                </FormItem>
                                <FormItem label={t('report:event.filter.fieldValueLabel')}>
                                    <Input value={this.state.fieldValue} name="fieldValue" id="blue" onChange={this.handleChange}/>
                                </FormItem>
                            </span>
                            :this.state.searchType=='rule'?
                            <span>
                                <FormItem label={t('report:event.filter.strategyLabel')}>
                                    <Select popupMatchSelectWidth={false} value={this.state.strategyName} onChange={this.handleSelect.bind(this,'strategyName')} style={{width:100}}
                                        options={this.props.strategyList.map((info)=>({label:info.label, value:info.value}))}
                                    />
                                </FormItem>
                                <FormItem label={t('report:event.filter.ruleLabel')}>
                                    <Select popupMatchSelectWidth={false} value={this.state.ruleId} onChange={this.handleSelect.bind(this,'ruleId')} style={{width:100}}
                                        options={ruleList==undefined?[]:ruleList.map((info)=>({label:info.label, value:info.type}))}
                                    />
                                </FormItem>
                            </span>
                            :this.state.searchType=='risk'?
                            <span>
                                <FormItem label={t('report:event.filter.strategyLabel')}>
                                    <Select popupMatchSelectWidth={false} value={this.state.strategyName} onChange={this.handleSelect.bind(this,'strategyName')} style={{width:100}}
                                        options={this.props.strategyList.map((info)=>({label:info.label, value:info.value}))}
                                    />
                                </FormItem>
                                <FormItem label={t('report:event.filter.decisionLabel')}>
                                    <Select popupMatchSelectWidth={false} value={this.state.risk} onChange={this.handleSelect.bind(this,'risk')} style={{width:100}}
                                        options={[{label:t('report:event.risk.pass'), value:'pass'},{label:t('report:event.risk.review'), value:'review'},{label:t('report:event.risk.reject'), value:'reject'}]}
                                    />
                                </FormItem>
                            </span>
                            :''}
                        </Form>
                        :''
                        }
                    </div>

                    <div id="table" className="fixed-table">
                        <Table 
                            dataSource={dataList} 
                            columns={columns} 
                            size="middle"
                            bordered
                            onRow={record => ({
                                onClick: () => this.showModal(record),
                                style: {cursor: 'pointer'},
                            })}
                            pagination={false}
                            loading={this.state.loading}
                            scroll={{ x: true }}
                            rowKey={record => record.id}
                        />
                        <div style={{width:"100%",marginTop:16,height:40}}>
                            <div style={{float:"right"}}>
                            <Pagination onChange={this.selectPage} defaultCurrent={this.state.pageNo} defaultPageSize={this.state.pageSize} total={this.state.rowCount} />
                            </div>
                        </div>
                    </div>
                    {this.state.aiExplain
                        ? <AiExplainModal open={this.state.aiExplain.open} url={this.state.aiExplain.url}
                            body={this.state.aiExplain.body} title={t('report:event.ai.title')}
                            onClose={()=>this.setState({aiExplain:null})}/>
                        : null}
                </div>);
	}
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层，业务 HOC（withParams/withOutletCtx 等）在外
export default withParams(withOutletCtx(withTranslation()(ListEvent)));
