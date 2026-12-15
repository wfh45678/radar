import React from 'react';
import {Button, Modal, Form, Row, Col, Input, InputNumber, Select, Cascader, Tooltip, message, Switch, Tag} from 'antd';
import {PlusOutlined, QuestionCircleOutlined} from '@ant-design/icons';
import {withTranslation} from 'react-i18next';
const FormItem = Form.Item;

// AGGREGATE 统计范围操作符（v7.3：ConditionOperator 常量比较类 14 个，与后端白名单一致）
const SCOPE_OPERATORS = ['Equal', 'NotEqual', 'Less', 'Less_Equal', 'Greater', 'Greater_Equal',
    'InList', 'NotInList', 'Contains', 'NotContains', 'StartsWith', 'NotStartsWith', 'IsNull', 'IsNotNull'];

import {FetchUtil} from '../../utils/fetchUtil';
import {FEATURE_TYPES, DERIVED_FUNCTIONS} from '../featureTypes';
import ComplexCondition from '../../common/ComplexCondition';
import {validateRules} from '../../utils/groovyUtil';

const formItemLayout = {labelCol: {span: 6}, wrapperCol: {span: 17}};

/**
 * 特征新建/编辑弹窗（v4.1，v5.4 增 MODEL）：按类型渲染五类编辑表单，
 * 统一保存 PUT /feature（definition 按 TYPE 组装 JSON）。
 * MODEL（算法模型）与 ENRICH 同构：definition {plugin, args, sourceFields} 委托算法模型插件。
 */
class FeatureModal extends React.Component {

    constructor(props) {
        super(props);
        this.state = {
            open: false,
            saving: false,

            id: null,
            type: 'ENRICH',
            label: '',
            featureName: '',
            orderNo: null,
            comment: '',
            status: 1,

            // ENRICH
            plugin: '',
            argsText: '',
            sourceFields: [],
            // AGGREGATE
            aggregateType: 'COUNT',
            searchField: '',
            intervalType: 5,
            intervalValue: 1,
            functionField: '',
            ruleDefinition: null,
            scopeConditions: [],
            // DERIVED
            fn: 'ADD',
            operands: [],   // [{column} | {const}]

            fieldList: [],
            pluginList: []
        };
    }

    componentDidMount() {
        FetchUtil('/feature/columns/' + this.props.scenarioId, 'GET', '',
            (data) => {
                this.setState({fieldList: data.data.list || []});
            });
        FetchUtil('/common/plugins', 'GET', '',
            (data) => {
                this.setState({pluginList: data.data.plugins || data.data.list || []});
            });
    }

    showModal = () => {
        if (this.props.row) {
            // 编辑：回填
            FetchUtil('/feature/' + this.props.row.id, 'GET', '',
                (data) => {
                    const f = data.data.feature;
                    const d = f.definition || {};
                    this.setState({
                        open: true,
                        id: f.id,
                        type: f.type,
                        label: f.label,
                        featureName: f.featureName,
                        orderNo: f.orderNo,
                        comment: f.comment,
                        status: f.status,
                        plugin: d.plugin || '',
                        argsText: d.args && typeof d.args === 'object' ? JSON.stringify(d.args) : (d.args || ''),
                        sourceFields: d.sourceFields || [],
                        aggregateType: d.aggregateType || 'COUNT',
                        searchField: d.searchField || '',
                        intervalType: d.searchIntervalType || 5,
                        intervalValue: d.searchIntervalValue || 1,
                        functionField: d.functionField || '',
                        ruleDefinition: d.filter || null,
                        scopeConditions: (d.conditions || []).map(c => ({column: (c.column || '').replace('fields.', ''), operator: c.operator || 'Equal', value: c.value || ''})),
                        fn: d.expression ? d.expression.fn : 'ADD',
                        operands: d.expression ? d.expression.args || [] : []
                    });
                });
        } else {
            this.setState({
                open: true, id: null, type: 'ENRICH', label: '', featureName: '', orderNo: null,
                comment: '', status: 1, plugin: '', argsText: '', sourceFields: [],
                aggregateType: 'COUNT', searchField: '', intervalType: 5, intervalValue: 1,
                functionField: '', ruleDefinition: null, scopeConditions: [], fn: 'ADD', operands: []
            });
        }
    }

    handleState = (name, value) => {
        this.setState({[name]: value});
    }

    handleChange = (e) => {
        this.handleState(e.target.name, e.target.value);
    }

    displayRender = (label) => label.join('.');

    // ===== 求值节点编辑（DERIVED）=====
    addOperand = () => {
        this.setState({operands: this.state.operands.concat([{column: ''}])});
    }

    removeOperand = (i) => {
        this.setState({operands: this.state.operands.filter((o, j) => j !== i)});
    }

    updateOperand = (i, key, value) => {
        this.setState({
            operands: this.state.operands.map((o, j) => {
                if (j === i) { o[key] = value; if (key === 'column') { delete o.const; } if (key === 'const') { delete o.column; } }
                return o;
            })
        });
    }

    // ===== AGGREGATE 过滤条件 =====
    handleFilterChange = (condition) => {
        this.setState({ruleDefinition: condition});
    }

    // ===== AGGREGATE 统计范围（v7.3：限定统计哪部分历史事件，AND 连接）=====
    addScopeCondition = () => {
        this.setState({scopeConditions: [...this.state.scopeConditions, {column: '', operator: 'Equal', value: ''}]});
    }

    updateScopeCondition = (i, key, value) => {
        this.setState({scopeConditions: this.state.scopeConditions.map((c, idx) => idx === i ? {...c, [key]: value} : c)});
    }

    removeScopeCondition = (i) => {
        this.setState({scopeConditions: this.state.scopeConditions.filter((c, idx) => idx !== i)});
    }

    validate = () => {
        const { t } = this.props;
        const s = this.state;
        if (!s.label) { return t('feature:modal.msg.requiredName'); }
        for (const ty of FEATURE_TYPES) {
            if (ty.value === s.type && (!s.featureName || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(s.featureName))) {
                return t('feature:modal.msg.invalidName');
            }
        }
        if (s.type === 'ENRICH' || s.type === 'MODEL') {
            if (!s.plugin) { return t('feature:modal.msg.pluginRequired'); }
            if (!s.featureName) { return t('feature:modal.msg.nameRequired'); }
        }
        if (s.type === 'AGGREGATE') {
            if (!s.searchField) { return t('feature:modal.msg.searchFieldRequired'); }
            if (['SUM', 'AVERAGE', 'MAX', 'MIN', 'SD', 'VARIANCE', 'DEVIATION', 'MEDIAN'].indexOf(s.aggregateType) >= 0 && !s.functionField) {
                return t('feature:modal.msg.functionFieldRequired');
            }
            if (s.ruleDefinition && !validateRules(s.ruleDefinition)) { return t('feature:modal.msg.filterIncomplete'); }
            for (let i = 0; i < (s.scopeConditions || []).length; i++) {
                const c = s.scopeConditions[i];
                if (!c.column) { return t('feature:modal.msg.scopeColumnRequired', {n: i + 1}); }
                if (!c.operator) { return t('feature:modal.msg.scopeOperatorRequired', {n: i + 1}); }
                if (!c.value && c.operator !== 'IsNull' && c.operator !== 'IsNotNull') {
                    return t('feature:modal.msg.scopeValueRequired', {n: i + 1});
                }
            }
        }
        if (s.type === 'DERIVED') {
            const arity = (DERIVED_FUNCTIONS.find(f => f.value === s.fn) || {arity: [2, 2]}).arity;
            if (s.operands.length < arity[0]) { return t('feature:modal.msg.operandMin', {n: arity[0]}); }
            for (const o of s.operands) {
                if (!o.column && (o.const === undefined || o.const === null || o.const === '')) {
                    return t('feature:modal.msg.operandMissing');
                }
            }
        }
        if (s.type === 'RATIO') {
            if (!s.operands[0] || !s.operands[1]) { return t('feature:modal.msg.ratioRequired'); }
        }
        return null;
    }

    buildDefinition = () => {
        const s = this.state;
        if (s.type === 'ENRICH' || s.type === 'MODEL') {
            let args = null;
            if (s.argsText && s.argsText.trim().startsWith('{')) {
                try { args = JSON.parse(s.argsText); } catch (e) { args = s.argsText; }
            } else {
                args = s.argsText || null;
            }
            return {plugin: s.plugin, args: args, sourceFields: s.sourceFields};
        }
        if (s.type === 'AGGREGATE') {
            return {
                aggregateType: s.aggregateType,
                searchField: s.searchField,
                searchIntervalType: s.intervalType,
                searchIntervalValue: Number(s.intervalValue) || 1,
                functionField: s.functionField || '',
                filter: s.ruleDefinition || null,
                conditions: (s.scopeConditions && s.scopeConditions.length)
                    ? s.scopeConditions.map(c => ({column: c.column, operator: c.operator, value: c.value || ''}))
                    : null
            };
        }
        if (s.type === 'DERIVED') {
            return {expression: {fn: s.fn, args: s.operands}};
        }
        if (s.type === 'RATIO') {
            return {
                left: s.operands[0] ? (s.operands[0].column || s.operands[0].const) : '',
                right: s.operands[1] ? (s.operands[1].column || s.operands[1].const) : '',
                operator: s.fn === 'SUB' ? 'SUB' : 'DIV',
                scale: 2, onZero: 'ZERO'
            };
        }
        return {};
    }

    handleSubmit = () => {
        const { t } = this.props;
        const error = this.validate();
        if (error) { message.warning(error); return; }
        const s = this.state;
        const param = {
            id: s.id || null,
            scenarioId: Number(this.props.scenarioId),
            featureName: s.featureName || '',
            label: s.label,
            type: s.type,
            orderNo: s.orderNo == null ? null : Number(s.orderNo),
            comment: s.comment,
            status: s.status || 1,
            definition: this.buildDefinition()
        };
        this.setState({saving: true});
        FetchUtil('/feature', 'PUT', JSON.stringify(param),
            (data) => {
                this.setState({saving: false});
                if (data.success) {
                    message.success(t('feature:modal.saved'));
                    this.setState({open: false});
                    this.props.reload && this.props.reload();
                } else {
                    message.error(data.msg);
                }
            });
    }

    renderPluginParams = () => {
        const { t } = this.props;
        const meta = this.state.pluginList.find(x => x.method === this.state.plugin || x.key === this.state.plugin);
        if (!meta || !meta.paramSchema || meta.paramSchema.length === 0) {
            return (
                <FormItem {...formItemLayout} label={t('feature:modal.pluginParamsLabel')}>
                    <Input type="textarea" rows={2} name="argsText" value={this.state.argsText}
                        onChange={this.handleChange} placeholder={t('feature:modal.pluginParamsPlaceholder')}/>
                </FormItem>
            );
        }
        return meta.paramSchema.map((d, i) => (
            <FormItem key={i} {...formItemLayout} label={d.label || d.name} required={d.required}>
                {d.options && d.options.length > 0 ?
                    <Select style={{width: 220}} value={this.argValue(d.name, d.defaultValue)}
                        onChange={(v) => this.setArg(d.name, v)}
                        options={d.options.map(o => ({label: o.label || o.value, value: o.value}))}/> :
                    (d.type === 'BOOLEAN' ?
                        <Switch checked={this.argValue(d.name, d.defaultValue) === true || this.argValue(d.name, d.defaultValue) === 'true'}
                            onChange={(v) => this.setArg(d.name, v)}/> :
                        <InputNumber style={{width: 220}} value={this.argValue(d.name, d.defaultValue)}
                            onChange={(v) => this.setArg(d.name, v)}/> )
                }
                {d.placeholder ? <Tooltip title={d.placeholder}><QuestionCircleOutlined style={{marginLeft: 6}}/></Tooltip> : null}
            </FormItem>
        ));
    }

    args = () => {
        // schema 模式参数的临时存储（写入 argsText JSON）
        if (!this.state.argsText || !this.state.argsText.trim().startsWith('{')) {
            return {};
        }
        try { return JSON.parse(this.state.argsText); } catch (e) { return {}; }
    }

    argValue = (name, defaultValue) => {
        const a = this.args();
        return a[name] !== undefined ? a[name] : defaultValue;
    }

    setArg = (name, value) => {
        const a = this.args();
        a[name] = value;
        this.setState({argsText: JSON.stringify(a)});
    }

    render() {
        const { t } = this.props;
        const s = this.state;
        const typeInfo = FEATURE_TYPES.find(ty => ty.value === s.type) || FEATURE_TYPES[0];
        const isEdit = !!this.props.row;
        const cascader = (value, onChange, placeholder) => (
            <Cascader style={{width: '100%'}} options={this.state.fieldList} allowClear={false}
                value={value ? value.split('.') : []}
                displayRender={this.displayRender}
                onChange={(v) => onChange(v.join('.'))}
                placeholder={placeholder || t('feature:modal.selectFieldPlaceholder')}/>
        );

        return (
            <span>
                {isEdit ?
                    <a onClick={this.showModal}>{t('feature:modal.edit')}</a> :
                    <Button type="primary" icon={<PlusOutlined/>} onClick={this.showModal}>{t('feature:modal.add')}</Button>}
                <Modal title={(isEdit ? t('feature:modal.editTitle') : t('feature:modal.addTitle')) + '（' + t('feature:type.' + typeInfo.value) + '）'}
                    open={this.state.open}
                    onCancel={() => this.setState({open: false})}
                    onOk={this.handleSubmit}
                    confirmLoading={this.state.saving}
                    width={860}>
                    <Form>
                        <FormItem {...formItemLayout} label={t('feature:modal.typeLabel')} required>
                            {isEdit ?
                                <Tag color={typeInfo.color}>{t('feature:type.' + typeInfo.value)}</Tag> :
                                <Select value={s.type} onChange={this.handleState.bind(this, 'type')}
                                    options={FEATURE_TYPES.map(ty => ({label: t('feature:type.' + ty.value), value: ty.value}))}/>}
                        </FormItem>
                        <FormItem {...formItemLayout} label={t('feature:modal.nameLabel')} required
                            help={!s.label ? '' : undefined} validateStatus={s.label ? 'success' : 'warning'}>
                            <Input name="label" value={s.label} onChange={this.handleChange} maxLength={32}/>
                        </FormItem>
                        <FormItem {...formItemLayout} label={t('feature:modal.identifierLabel')} required
                            extra={t('feature:modal.identifierExtra')}>
                            <Input name="featureName" value={s.featureName} onChange={this.handleChange}
                                placeholder={t('feature:modal.identifierPlaceholder')} maxLength={64}/>
                        </FormItem>
                        <FormItem {...formItemLayout} label={t('feature:modal.orderLabel')}>
                            <InputNumber min={0} value={s.orderNo} onChange={this.handleState.bind(this, 'orderNo')}/>
                            <Tooltip title={t('feature:modal.orderTip')}><QuestionCircleOutlined style={{marginLeft: 6}}/></Tooltip>
                        </FormItem>
                        <FormItem {...formItemLayout} label={t('feature:modal.commentLabel')}>
                            <Input name="comment" value={s.comment} onChange={this.handleChange} maxLength={128}/>
                        </FormItem>

                        <div style={{borderTop: '1px dashed var(--line)', margin: '8px 0 16px'}}></div>

                        {(s.type === 'ENRICH' || s.type === 'MODEL') && (
                            <div>
                                <FormItem {...formItemLayout} label={s.type === 'MODEL' ? t('feature:modal.modelPluginLabel') : t('feature:modal.pluginLabel')} required>
                                    <Select showSearch style={{width: 300}} value={s.plugin || undefined}
                                        placeholder={t('feature:modal.selectPlugin')}
                                        onChange={this.handleState.bind(this, 'plugin')}
                                        options={this.state.pluginList.map(x => ({label: (x.pluginName || x.key) + '（' + x.key + '）', value: x.key}))}/>
                                </FormItem>
                                <FormItem {...formItemLayout} label={t('feature:modal.sourceFieldsLabel')} required
                                    extra={t('feature:modal.sourceFieldsExtra')}>
                                    <Select mode="tags" style={{width: 300}} value={s.sourceFields}
                                        placeholder={t('feature:modal.sourceFieldsPlaceholder')}
                                        onChange={this.handleState.bind(this, 'sourceFields')}
                                        options={this.state.fieldList.map(g => ({label: g.label, value: g.value, children: (g.children || []).map(c => ({label: c.label, value: c.value}))}))}/>
                                </FormItem>
                                {this.renderPluginParams()}
                            </div>
                        )}

                        {s.type === 'AGGREGATE' && (
                            <div>
                                <FormItem {...formItemLayout} label={t('feature:modal.aggregateTypeLabel')} required>
                                    <Select style={{width: 220}} value={s.aggregateType}
                                        onChange={this.handleState.bind(this, 'aggregateType')}
                                        options={[
                                            {label: t('feature:modal.aggType.COUNT'), value: 'COUNT'},
                                            {label: t('feature:modal.aggType.DISTINCT_COUNT'), value: 'DISTINCT_COUNT'},
                                            {label: t('feature:modal.aggType.SUM'), value: 'SUM'},
                                            {label: t('feature:modal.aggType.AVERAGE'), value: 'AVERAGE'},
                                            {label: t('feature:modal.aggType.MAX'), value: 'MAX'},
                                            {label: t('feature:modal.aggType.MIN'), value: 'MIN'},
                                            {label: t('feature:modal.aggType.SD'), value: 'SD'},
                                            {label: t('feature:modal.aggType.VARIANCE'), value: 'VARIANCE'},
                                            {label: t('feature:modal.aggType.DEVIATION'), value: 'DEVIATION'},
                                            {label: t('feature:modal.aggType.MEDIAN'), value: 'MEDIAN'}
                                        ]}/>
                                </FormItem>
                                <FormItem {...formItemLayout} label={t('feature:modal.searchFieldLabel')} required
                                    extra={t('feature:modal.searchFieldExtra')}>
                                    {cascader(s.searchField, (v) => this.handleState('searchField', v))}
                                </FormItem>
                                <FormItem label={t('feature:modal.timeWindowLabel')} required labelCol={{span: 7}} wrapperCol={{span: 16}}
                                    extra={t('feature:modal.timeWindowExtra')}>
                                    {t('feature:modal.timeWindowPrefix')}
                                    <InputNumber min={1} style={{width: 80, margin: '0 6px'}} value={s.intervalValue}
                                        onChange={this.handleState.bind(this, 'intervalValue')}/>
                                    <Select style={{width: 100}} value={s.intervalType}
                                        onChange={this.handleState.bind(this, 'intervalType')}
                                        options={[
                                            {label: t('feature:modal.unit.year'), value: 1}, {label: t('feature:modal.unit.month'), value: 2}, {label: t('feature:modal.unit.day'), value: 5},
                                            {label: t('feature:modal.unit.hour'), value: 11}, {label: t('feature:modal.unit.minute'), value: 12}, {label: t('feature:modal.unit.second'), value: 13}]}/>
                                </FormItem>
                                {['SUM', 'AVERAGE', 'MAX', 'MIN', 'SD', 'VARIANCE', 'DEVIATION', 'MEDIAN'].indexOf(s.aggregateType) >= 0 && (
                                    <FormItem {...formItemLayout} label={t('feature:modal.functionFieldLabel')} required>
                                        {cascader(s.functionField, (v) => this.handleState('functionField', v))}
                                    </FormItem>
                                )}
                                <FormItem {...formItemLayout} label={t('feature:modal.scopeLabel')}
                                    extra={t('feature:modal.scopeExtra')}>
                                    {s.scopeConditions.map((c, i) => (
                                        <Row key={i} gutter={8} style={{marginBottom: 6}}>
                                            <Col span={9}>
                                                {cascader(c.column, (v) => this.updateScopeCondition(i, 'column', v))}
                                            </Col>
                                            <Col span={6}>
                                                <Select style={{width: '100%'}} value={c.operator}
                                                    onChange={(v) => this.updateScopeCondition(i, 'operator', v)}
                                                    options={SCOPE_OPERATORS.map(op => ({label: op, value: op}))}/>
                                            </Col>
                                            <Col span={7}>
                                                {c.operator === 'IsNull' || c.operator === 'IsNotNull' ? null :
                                                    <Input value={c.value} placeholder={c.operator === 'InList' || c.operator === 'NotInList' ? t('feature:modal.scopeListPlaceholder') : ''}
                                                        onChange={(e) => this.updateScopeCondition(i, 'value', e.target.value)}/>}
                                            </Col>
                                            <Col span={2}>
                                                <a style={{color: 'var(--danger)'}} onClick={() => this.removeScopeCondition(i)}>{t('feature:modal.delete')}</a>
                                            </Col>
                                        </Row>
                                    ))}
                                    <Button type="dashed" icon={<PlusOutlined/>} onClick={this.addScopeCondition}>{t('feature:modal.addScopeCondition')}</Button>
                                </FormItem>
                                <FormItem {...formItemLayout} label={t('feature:modal.filterLabel')}
                                    extra={t('feature:modal.filterExtra')}>
                                    {s.ruleDefinition ?
                                        <ComplexCondition fieldList={this.state.fieldList} dataList={[]}
                                            condition={s.ruleDefinition} changeParentCondition={this.handleFilterChange} index={0}/> :
                                        <Button onClick={() => this.handleState('ruleDefinition', {class: 'PDCT', enabled: true, linking: 'All', conditions: []})}>
                                            {t('feature:modal.addFilter')}
                                        </Button>}
                                </FormItem>
                            </div>
                        )}

                        {s.type === 'DERIVED' && (
                            <div>
                                <FormItem {...formItemLayout} label={t('feature:modal.fnLabel')} required>
                                    <Select style={{width: 220}} value={s.fn} onChange={this.handleState.bind(this, 'fn')}
                                        options={DERIVED_FUNCTIONS.map(f => ({label: t('feature:fn.' + f.value) + '（' + f.value + '）', value: f.value}))}/>
                                </FormItem>
                                <FormItem {...formItemLayout} label={t('feature:modal.operandLabel')} required>
                                    {s.operands.map((o, i) => (
                                        <Row key={i} gutter={8} style={{marginBottom: 6}}>
                                            <Col span={17}>
                                                {o.const !== undefined ?
                                                    <Input addonBefore={t('feature:modal.constAddon')} value={o.const}
                                                        onChange={(e) => this.updateOperand(i, 'const', e.target.value)}/> :
                                                    cascader(o.column, (v) => this.updateOperand(i, 'column', v))}
                                            </Col>
                                            <Col span={6}>
                                                <Button size="small" onClick={() => this.updateOperand(i, 'const', o.const !== undefined ? o.column : '')}>
                                                    {o.const !== undefined ? t('feature:modal.toVariable') : t('feature:modal.toConstant')}
                                                </Button>
                                                {' '}<a style={{color: 'var(--danger)'}} onClick={this.removeOperand.bind(this, i)}>{t('feature:modal.delete')}</a>
                                            </Col>
                                        </Row>
                                    ))}
                                    <Button type="dashed" icon={<PlusOutlined/>} onClick={this.addOperand}>{t('feature:modal.addOperand')}</Button>
                                </FormItem>
                            </div>
                        )}

                        {s.type === 'RATIO' && (
                            <div>
                                <FormItem {...formItemLayout} label={t('feature:modal.ratioFnLabel')} required>
                                    <Select style={{width: 220}} value={s.fn === 'ADD' ? 'ADD' : (s.fn)}
                                        onChange={this.handleState.bind(this, 'fn')}
                                        options={[{label: t('feature:modal.ratioDiv'), value: 'DIV'}, {label: t('feature:modal.ratioSub'), value: 'SUB'}]}/>
                                </FormItem>
                                {[0, 1].map(i => (
                                    <FormItem key={i} {...formItemLayout} label={i === 0 ? t('feature:modal.ratioLeft') : t('feature:modal.ratioRight')} required>
                                        {cascader((s.operands[i] && s.operands[i].column) || '',
                                            (v) => {
                                                const ops = s.operands.slice();
                                                ops[i] = {column: v};
                                                this.setState({operands: ops});
                                            })}
                                    </FormItem>
                                ))}
                            </div>
                        )}
                    </Form>
                </Modal>
            </span>
        );
    }
}

// HOC 顺序（全站范式，T2 照抄）：withTranslation 包最内层
export default withTranslation()(FeatureModal);
