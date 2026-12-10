package com.pgmmers.radar.model.query;

public class EventExportQuery extends PageQuery {
	
	  private String[] fields;
	  
	  private String[] features;
	  
	  private String[] rules;
	  
	  private String[] strategies;

	  /** 事件查询条件(随导出请求一并提交,替代原 HTTP session 传递) */
	  private TermQuery term;

	public String[] getFields() {
		return fields;
	}

	public void setFields(String[] fields) {
		this.fields = fields;
	}

	public String[] getFeatures() {
		return features;
	}

	public void setFeatures(String[] features) {
		this.features = features;
	}

	public String[] getRules() {
		return rules;
	}

	public void setRules(String[] rules) {
		this.rules = rules;
	}

	public String[] getStrategies() {
		return strategies;
	}

	public void setStrategies(String[] strategies) {
		this.strategies = strategies;
	}

	public TermQuery getTerm() {
		return term;
	}

	public void setTerm(TermQuery term) {
		this.term = term;
	}

}
