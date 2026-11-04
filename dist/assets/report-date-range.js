window.ReportDateRange=(()=>{
 let start='',end='';
 const valid=value=>!value||/^\d{4}-(0[1-9]|1[0-2])$/.test(value);
 function validate(from,to){return !valid(from)||!valid(to)?'Enter valid start and end months.':from&&to&&from>to?'Start month must be before or equal to end month.':'';}
 function filter(rows,from=start,to=end){return rows.filter(r=>(!from||r.month>=from)&&(!to||r.month<=to));}
 function label(){return `${start||'First saved month'} to ${end||'Latest saved month'} (inclusive)`;}
 function controls(prefix){return `<fieldset class="report-date-range"><legend>Trend date range</legend><div class="parent-attendance-tools"><label for="${prefix}-from">Start month<input type="month" id="${prefix}-from" value="${start}"></label><label for="${prefix}-to">End month<input type="month" id="${prefix}-to" value="${end}"></label><button type="button" class="btn light" id="${prefix}-apply">Apply range</button><button type="button" class="btn light" id="${prefix}-reset">All months</button></div><p class="note" role="status" id="${prefix}-range-status">Showing ${label()}. Applies to charts and PDF trends. The monthly summary keeps its selected report month.</p></fieldset>`;}
 function bind(host,prefix){
  const apply=reset=>{const from=reset?'':host.querySelector('#'+prefix+'-from').value,to=reset?'':host.querySelector('#'+prefix+'-to').value,error=validate(from,to);if(error){host.querySelector('#'+prefix+'-range-status').textContent=error;return;}start=from;end=to;window.dispatchEvent(new Event('report-date-change'));document.getElementById(prefix+'-'+(reset?'reset':'apply'))?.focus();};
  host.querySelector('#'+prefix+'-apply').onclick=()=>apply(false);host.querySelector('#'+prefix+'-reset').onclick=()=>apply(true);
 }
 return {filter,label,validate,controls,bind,get start(){return start;},get end(){return end;}};
})();
