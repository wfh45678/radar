import React from 'react';
import {Form,Button,Table,Select,DatePicker} from 'antd';
import { Link } from 'react-router';
import {withTranslation} from 'react-i18next';
import * as echarts from 'echarts/core';
import {BarChart} from 'echarts/charts';
import {GridComponent, LegendComponent, TooltipComponent} from 'echarts/components';
import {CanvasRenderer} from 'echarts/renderers';
import {ThemeContext} from '../../appearance';
import dayjs from 'dayjs';


const FormItem=Form.Item;
const RangePicker = DatePicker.RangePicker;

import {FetchUtil} from '../utils/fetchUtil';
import {withOutletCtx} from '../utils/routerUtil';
echarts.use([BarChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

class RuleGraph extends React.Component{
    static contextType = ThemeContext;
    chartRef = React.createRef();

	
	constructor(props){
		super(props);

		this.state={
			scenarioId:'',
			tData:[],

			loading:true,

			pageNo:1,
			rowCount:0,

			ruleLabelList:[],
			countList:[],

			scenarioList:[],
			fieldList:[],
			beginTime:dayjs().add(-1,'months'),
			endTime:dayjs(),
            rangeSelect:'-1'
		}

	}
	

	 // 获取表格数据
    fetchTableData=(value)=>{
        this.setState({loading:true});
 		let param={};
        param.beginTime=this.state.beginTime.format('YYYY-MM-DD HH:mm:ss');
        param.endTime=this.state.endTime.format('YYYY-MM-DD HH:mm:ss');

        FetchUtil('/rule/hitsSort/'+value,'POST',JSON.stringify(param),
            (data) => {
				this.setState({
					countList:data.data.hits.map((hit)=>{return hit.count}),
					ruleLabelList:data.data.hits.map((hit)=>{return hit.ruleLable}),
					tData:data.data.hits,
					loading:false
				});
				
            }
		);
    }

    componentDidMount=()=>{
        this.chart = echarts.init(this.chartRef.current);
        this.observer = new ResizeObserver(() => this.chart.resize());
        this.observer.observe(this.chartRef.current);
        this.fetchTableData(this.props.scenarioId);
    }

    componentWillUnmount() {
        this.observer.disconnect();
        this.chart.dispose();
    }

    handleSearch = () => {
        this.setState({loading:true});
 		this.fetchTableData(this.props.scenarioId);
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

	render(){
		const { t } = this.props;

		/*定义表格列*/
		const columns = [
			{
				title: t('report:graph.col.field'),
				dataIndex: 'ruleLable'
			},
			{
				title: t('report:graph.col.hits'),
				dataIndex: 'count'
			},
			{
				title: t('report:graph.col.action'),
				dataIndex: 'handle',
				render:(v,r)=>{
					return <Link to={"/ruleid/"+this.props.scenarioId+"/"+r.id+"/"+r.strategyName} target="_blank">{t('report:graph.col.view')}</Link>;
				}

			}
		];

		return (
			<div className="ant-layout-content">
				<div id="serachCond">
                        <Form layout="inline">
                            <FormItem label={t('report:graph.filter.timeLabel')}>
								<Select popupMatchSelectWidth={false} showSearch placeholder={t('report:graph.filter.rangePlaceholder')} value={this.state.rangeSelect} onChange={this.handleChangeDate} style={{width:100,marginRight:10}}
						options={[{label:t('report:graph.filter.range3d'), value:'-3'},{label:t('report:graph.filter.range7d'), value:'-7'},{label:t('report:graph.filter.range1m'), value:'-1'}]}
					/>
                                <RangePicker allowClear={false} value={[this.state.beginTime,this.state.endTime]} showTime format="YYYY/MM/DD HH:mm:ss" onChange={this.handleCalendar} />
                            </FormItem>
                            <Button type="primary" onClick={this.handleSearch}>{t('report:graph.filter.search')}</Button>
                        </Form>
					</div>
                <div id="echartsMain" ref={this.chartRef} style={{width:"100%",height:400}}></div>
            	<div id="table">
					<Table
						dataSource={this.state.tData}
						columns={columns}
						size="middle"
						bordered
						pagination={false}
						loading={this.state.loading}
						rowKey={record => record.id}
					/>
				</div>
           </div>
		);
	}

	componentDidUpdate=(prevProps)=>{
		const { t } = this.props;
		if(prevProps && prevProps.scenarioId!=this.props.scenarioId){
			this.fetchTableData(this.props.scenarioId);
		}
        const {accent, ink, line, muted, page} = this.context.palette;
        this.chart.setOption({
            color: [accent],
            textStyle: {color: ink},
            tooltip: {
                backgroundColor: page,
                borderColor: line,
                textStyle: {color: ink},
				trigger: 'axis',
				axisPointer : {            // 坐标轴指示器，坐标轴触发有效
					type : 'shadow'        // 默认为直线，可选为：'line' | 'shadow'
				}
			},
			legend: {
                textStyle: {color: ink},
				data: [t('report:graph.hits')]
			},
			grid: {
				left: '3%',
				right: 46,
				bottom: '3%',
				containLabel: true
			},
			xAxis:  {
				type: 'value',
                axisLabel: {color: muted},
                splitLine: {lineStyle: {color: line}}
			},
			yAxis: {
				type: 'category',
                axisLabel: {color: muted},
                axisLine: {lineStyle: {color: line}},
				data: this.state.ruleLabelList
			},
			series: [
				{
					name: t('report:graph.hits'),
					type: 'bar',
					barMaxWidth: 40,
                    itemStyle: {borderRadius: [0, 6, 6, 0]},
					label: {
						show: true,
						position: 'right', color: ink
					},
					data: this.state.countList
				}
			]
		});
	}
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层，业务 HOC（withOutletCtx 等）在外
export default withOutletCtx(withTranslation()(RuleGraph));
