import React from 'react';
import {Breadcrumb, Menu, Form, Select, Card, Row, Col} from 'antd';
import {Link} from 'react-router';
import {withTranslation} from 'react-i18next';
const FormItem=Form.Item;

import {FetchUtil} from '../utils/fetchUtil';

class ConfigCenter extends React.Component{

	render() {
		const { t } = this.props;
		return (
				<div className="ant-layout-wrapper">
					<div className="ant-layout-breadcrumb">
	                    <Breadcrumb items={[t('common:config.breadcrumb.home'), t('common:config.breadcrumb.title')]}/>
	                </div>
				  <div className="ant-layout-container">
				  	 <Row gutter={8}>

						<Col span={6}>
						    <Card size="small" title={t('common:config.datalist.title')} extra={<Link to={"/datalist/1"}>More</Link>} style={{ width: 300 }}>
						     	  <p>{t('common:config.datalist.desc')}</p>
						     	  <p>&nbsp;</p>
						     	  <Link to={"/datalist/1"}>{t('common:config.enter')}</Link>
						    </Card>
						</Col>
						<Col span={6}>
						    <Card size="small" title={t('common:config.todo.title')} extra={<a >More</a>} style={{ width: 300 }}>
						      	<p>{t('common:config.todo.desc')}</p>
						      	<p>&nbsp;</p>
						     	<Link >{t('common:config.enter')}</Link>
						    </Card>
						</Col>
						<Col span={6} />

						<Col span={6} />

				  	 </Row>
					 <Row>
					 	
					 </Row>

				  </div>
				</div>
			);
	}
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层
export default withTranslation()(ConfigCenter);