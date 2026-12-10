import React from 'react';
import { Link, Outlet } from 'react-router';

import {Tooltip,Dropdown} from 'antd';
import {HomeOutlined, LineChartOutlined, ApiOutlined, RobotOutlined, LogoutOutlined, UserOutlined, KeyOutlined} from '@ant-design/icons';
import './Index.less';
import {FetchUtil} from './utils/fetchUtil';
import ChangePasswordModal from './common/ChangePasswordModal';
import LangSwitch from './common/LangSwitch';

export default class Index extends React.Component{
    constructor(props){
        super(props);
        this.state={
            pwdVisible:false
        };
    }
    handleLogout=()=>{
      FetchUtil('/user/logout','GET','',
            (data) => {
                window.location.href="#/login";
                localStorage.setItem('x-auth-token','')
            });
    }

    render(){

        return (


      <div className="ant-layout-ceiling-demo">
      <div className="ant-layout-header">
        <div className="ant-layout-wrapper">
          <div className="ant-layout-logo">
            <Tooltip title="回到首页"><Link to="/scenarioList"><HomeOutlined /></Link></Tooltip>
          </div>
          <div className="ant-layout-logo">
            <Tooltip title="统计报表"><Link to="/report"><LineChartOutlined /></Link></Tooltip>
          </div>
          <div className="ant-layout-logo">
            <Tooltip title="插件管理"><Link to="/plugins"><ApiOutlined /></Link></Tooltip>
          </div>
          <div className="ant-layout-logo">
            <Tooltip title="AI 设置"><Link to="/aiSetting"><RobotOutlined /></Link></Tooltip>
          </div>

          <div className="ant-layout-logo" style={{float:"right",marginRight:0}}>
            <Dropdown menu={{items:[
                {key:'pwd',icon:<KeyOutlined />,label:'修改密码',onClick:()=>this.setState({pwdVisible:true})},
                {type:'divider'},
                {key:'logout',icon:<LogoutOutlined />,label:'退出登录',onClick:this.handleLogout}
            ]}} trigger={['click']}>
              <a onClick={(e)=>e.preventDefault()}>
                <Tooltip title="账号"><UserOutlined /></Tooltip>
              </a>
            </Dropdown>
          </div>
          <div className="ant-layout-logo" style={{float:"right",marginRight:16}}>
            <LangSwitch/>
          </div>
          <div className="ant-layout-logo" style={{float:"right",marginRight:100}}>
               <a target="_blank" href='https://gitee.com/freshday/radar'><img src='https://gitee.com/freshday/radar/badge/star.svg?theme=gvp' alt='star'></img></a>
          </div>
        </div>
      </div>
      <div className="ant-layout-main">
          <Outlet />
        </div>
      <ChangePasswordModal visible={this.state.pwdVisible} onCancel={()=>this.setState({pwdVisible:false})}/>
    </div>
        );
    }
}
