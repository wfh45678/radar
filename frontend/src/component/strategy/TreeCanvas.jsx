import React,{Component} from 'react';
import {withTranslation} from 'react-i18next';

const NODE_W=168, NODE_H=56, X_GAP=40, Y_GAP=48;
const ZOOM_MIN=0.2, ZOOM_MAX=2;

// 显示名经 i18n：渲染点用 t('strategy:treeCanvas.decision.' + key)（label 静态常量无法响应 languageChanged）
const DECISIONS={
    pass:{color:'var(--success)'},
    review:{color:'var(--warning)'},
    reject:{color:'var(--danger)'}
};

const truncate=(s,n)=>{
    s=(s==null?'':String(s));
    return s.length>n ? s.slice(0,n-1)+'…' : s;
};

/**
 * 决策树画布（v5.5，零依赖 SVG）：二叉树自动布局——叶节点按中序分配横向槽位，
 * 条件节点取子节点中点、纵向按深度分层；是/否分支贝塞尔连线（中点标注）；
 * 滚轮缩放（以光标为中心）+ 空白拖拽平移 + 适配视图。
 * 纯展示组件：节点增删改逻辑留在 DecisionTreeEditor，点击卡片回调 onSelect 联动编辑面板。
 * 游离节点（未挂接/从根不可达）排布于主树下方独立行，橙色虚线描边标识。
 */
class TreeCanvas extends Component{

    constructor(props){
        super(props);
        this.state={tx:40,ty:40,scale:1,panning:false};
        this.panStart=null;
        this.containerRef=React.createRef();
    }

    componentDidMount(){
        // React 的 onWheel 为 passive 监听，preventDefault 需原生非 passive 监听
        this.containerRef.current.addEventListener('wheel',this.handleWheel,{passive:false});
        this.fitView();
    }

    componentWillUnmount(){
        const el=this.containerRef.current;
        if(el){ el.removeEventListener('wheel',this.handleWheel); }
    }

    componentDidUpdate(prevProps){
        // 结构变化（增删节点/换根）后重新适配视图，避免新分支溢出可视区
        if(prevProps.nodes.length!==this.props.nodes.length||prevProps.rootId!==this.props.rootId){
            this.fitView();
        }
    }

    // ===== 布局 =====
    computeLayout=()=>{
        const {nodes,rootId}=this.props;
        const byId=new Map(nodes.map(n=>[n.id,n]));
        const positions=new Map();
        const placed=new Set();
        let counter=0;
        const place=(id,depth)=>{
            const n=byId.get(id);
            if(!n||placed.has(id)){ return null; } // placed 兼作脏状态（环路）防护
            placed.add(id);
            let pos;
            if(n.type==='CONDITION'&&(byId.get(n.trueChild)||byId.get(n.falseChild))){
                const t=place(n.trueChild,depth+1);
                const f=place(n.falseChild,depth+1);
                const xs=[t,f].filter(Boolean).map(p=>p.x+NODE_W/2);
                if(xs.length===0){
                    pos={x:counter*(NODE_W+X_GAP),y:depth*(NODE_H+Y_GAP)};
                    counter+=1;
                }else{
                    pos={x:xs.reduce((a,b)=>a+b,0)/xs.length-NODE_W/2,y:depth*(NODE_H+Y_GAP)};
                }
            }else{
                pos={x:counter*(NODE_W+X_GAP),y:depth*(NODE_H+Y_GAP)};
                counter+=1;
            }
            positions.set(id,pos);
            return pos;
        };
        if(rootId&&byId.get(rootId)){ place(rootId,0); }
        // 游离节点：主树未覆盖的节点，独立一行排布
        const orphans=nodes.filter(n=>!placed.has(n.id));
        const maxY=[...positions.values()].reduce((m,p)=>Math.max(m,p.y),0);
        orphans.forEach((n,i)=>{
            positions.set(n.id,{x:i*(NODE_W+X_GAP),y:maxY+NODE_H+Y_GAP+36});
        });
        return {positions,orphans:orphans.map(n=>n.id)};
    }

    fitView=()=>{
        const positions=this.computeLayout().positions;
        const el=this.containerRef.current;
        if(!el||positions.size===0){ return; }
        const rect=el.getBoundingClientRect();
        let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
        positions.forEach(p=>{
            minX=Math.min(minX,p.x); minY=Math.min(minY,p.y);
            maxX=Math.max(maxX,p.x+NODE_W); maxY=Math.max(maxY,p.y+NODE_H);
        });
        const bw=maxX-minX,bh=maxY-minY,pad=28;
        const scale=Math.min(ZOOM_MAX,
            Math.max(ZOOM_MIN,Math.min((rect.width-pad*2)/bw,(rect.height-pad*2)/bh,1.25)));
        this.setState({
            scale:scale,
            tx:(rect.width-bw*scale)/2-minX*scale,
            ty:(rect.height-bh*scale)/2-minY*scale
        });
    }

    // ===== 视口交互 =====
    handleWheel=(e)=>{
        e.preventDefault();
        const rect=this.containerRef.current.getBoundingClientRect();
        const cx=e.clientX-rect.left,cy=e.clientY-rect.top;
        const next=Math.min(ZOOM_MAX,Math.max(ZOOM_MIN,this.state.scale*Math.pow(1.0015,-e.deltaY)));
        const k=next/this.state.scale;
        this.setState({
            scale:next,
            tx:cx-(cx-this.state.tx)*k,
            ty:cy-(cy-this.state.ty)*k
        });
    }

    onBgMouseDown=(e)=>{
        this.panStart={x:e.clientX,y:e.clientY,tx:this.state.tx,ty:this.state.ty};
        this.setState({panning:true});
    }

    onMouseMove=(e)=>{
        if(!this.state.panning||!this.panStart){ return; }
        this.setState({
            tx:this.panStart.tx+(e.clientX-this.panStart.x),
            ty:this.panStart.ty+(e.clientY-this.panStart.y)
        });
    }

    onMouseUp=()=>{
        this.panStart=null;
        if(this.state.panning){ this.setState({panning:false}); }
    }

    onNodeClick=(e,id)=>{
        e.stopPropagation();
        if(this.props.onSelect){ this.props.onSelect(id); }
    }

    // ===== 渲染 =====
    renderPill=(x,y,color,text)=>{
        const w=text.length*12+16;
        return (
            <g>
                <rect x={x} y={y} width={w} height={18} rx={9} fill={color}/>
                <text x={x+w/2} y={y+13} textAnchor="middle" fill="var(--surface)" fontSize={11}>{text}</text>
            </g>
        );
    }

    renderNode=(n,pos,selected,orphan)=>{
        const { t } = this.props;
        const isLeaf=n.type==='LEAF';
        const decisionKey=(isLeaf&&DECISIONS[n.decision])?n.decision:'pass';
        const decision=isLeaf?{key:decisionKey,color:DECISIONS[decisionKey].color}:null;
        const border=isLeaf?decision.color:'var(--accent)';
        const isRoot=n.id===this.props.rootId;
        return (
            <g key={n.id} transform={'translate('+pos.x+','+pos.y+')'}
                onClick={(e)=>this.onNodeClick(e,n.id)} style={{cursor:'pointer'}}>
                <rect width={NODE_W} height={NODE_H} rx={8}
                    fill={selected?'var(--tint)':'var(--surface)'}
                    stroke={selected?'var(--accent)':(orphan?'var(--warning)':border)}
                    strokeWidth={selected?2.5:1.5}
                    strokeDasharray={orphan&&!selected?'5,3':undefined}/>
                <text x={10} y={22} fontSize={13} fontWeight={600} fill="var(--ink)">
                    {truncate(n.label||(isLeaf?t('strategy:treeCanvas.unnamedLeaf'):t('strategy:treeCanvas.unnamed')),14)}
                </text>
                {isRoot?this.renderPill(NODE_W-44,8,'var(--accent)',t('strategy:treeCanvas.root')):null}
                {isLeaf?(
                    <g>
                        {this.renderPill(10,32,decision.color,t('strategy:treeCanvas.decision.'+decision.key))}
                        <text x={68} y={46} fontSize={12} fill="var(--muted)">{t('strategy:treeCanvas.score', {n: n.score==null?0:n.score})}</text>
                    </g>
                ):(
                    <text x={10} y={46} fontSize={12} fill="var(--muted)">{t('strategy:treeCanvas.condition')}{orphan?t('strategy:treeCanvas.orphan'):''}</text>
                )}
            </g>
        );
    }

    render(){
        const { t } = this.props;
        const {nodes,rootId,selectedId}=this.props;
        const {tx,ty,scale,panning}=this.state;
        const {positions,orphans}=this.computeLayout();
        const byId=new Map(nodes.map(n=>[n.id,n]));
        const orphanSet=new Set(orphans);
        const yesLabel=t('strategy:treeCanvas.yes');
        const noLabel=t('strategy:treeCanvas.no');
        const edges=[];
        nodes.forEach(n=>{
            if(n.type!=='CONDITION'){ return; }
            [['trueChild',yesLabel],['falseChild',noLabel]].forEach(([key,label])=>{
                const from=positions.get(n.id);
                const to=positions.get(n[key]);
                if(!from||!to){ return; }
                const px=from.x+NODE_W/2,py0=from.y+NODE_H;
                const cx=to.x+NODE_W/2,cy=to.y;
                const mx=(py0+cy)/2;
                edges.push({key:n.id+'_'+key,d:'M '+px+','+py0+' C '+px+','+mx+' '+cx+','+mx+' '+cx+','+cy,
                    lx:(px+cx)/2,ly:(py0+cy)/2,label:label});
            });
        });
        return (
            <div ref={this.containerRef}
                style={{position:'relative',width:'100%',height:520,overflow:'hidden',
                    border:'1px solid var(--line)',borderRadius:4,
                    background:'var(--page)',cursor:panning?'grabbing':'default'}}
                onMouseMove={this.onMouseMove} onMouseUp={this.onMouseUp} onMouseLeave={this.onMouseUp}>
                <div style={{position:'absolute',right:8,top:8,zIndex:2}}>
                    <button onClick={this.fitView}
                        style={{padding:'2px 10px',fontSize:12,border:'1px solid var(--line)',
                            borderRadius:4,background:'var(--surface)',cursor:'pointer'}}>{t('strategy:treeCanvas.fitView')}</button>
                </div>
                <svg width="100%" height="100%" style={{display:'block'}}>
                    <rect data-bg="1" x={-100000} y={-100000} width={200000} height={200000}
                        fill="transparent" onMouseDown={this.onBgMouseDown}/>
                    <g transform={'translate('+tx+','+ty+') scale('+scale+')'}>
                        {edges.map(e=>(
                            <g key={e.key}>
                                <path d={e.d} fill="none" stroke="var(--muted)" strokeWidth={1.5}/>
                                <rect x={e.lx-11} y={e.ly-10} width={22} height={17} rx={3}
                                    fill="var(--surface)" stroke={e.label===yesLabel?'var(--success)':'var(--warning)'} strokeWidth={1}/>
                                <text x={e.lx} y={e.ly+2} textAnchor="middle" fontSize={11} fill="var(--muted)">
                                    {e.label}
                                </text>
                            </g>
                        ))}
                        {nodes.map(n=>{
                            const pos=positions.get(n.id);
                            if(!pos){ return null; }
                            return this.renderNode(n,pos,selectedId===n.id,orphanSet.has(n.id));
                        })}
                    </g>
                </svg>
            </div>
        );
    }
}

// 范式：withTranslation 包最内层
export default withTranslation()(TreeCanvas);
