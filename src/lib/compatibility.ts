import { byId as catalogById, parts as catalogParts, required } from '@/data/catalog';
import { Part, Result, Selection, Slot } from './types';
import demoRuleData from '@/data/demo-rules.json';
export type CompatibilityRule={source:Slot;target:Slot;fields:string[];mismatchStatus:'incompatible'|'warning';reason:string};
const demoRules:CompatibilityRule[]=demoRuleData as CompatibilityRule[];
let rules=demoRules;
export function setCompatibilityRules(next:CompatibilityRule[]){rules=next}
export function resetCompatibilityRules(){rules=demoRules}
/**
 * 兼容性判定的上下文。默认读模块级目录与规则，保证既有调用点行为不变；
 * 求解内核必须显式传入，才能做到纯函数、可单测、可在 CLI/MCP 里脱离 React 运行。
 */
export type CheckContext={rules?:CompatibilityRule[];lookup?:(id?:string)=>Part|undefined;parts?:Part[];
 /**
  * 增量求解专用：为 true 时，"对方槽位尚未选中"不判为 unknown（直接跳过该约束），
  * 但"对方已选中而字段缺失"仍判 unknown，以及配列/键帽覆盖这类自足检查照常执行。
  * 缺省 false，保证既有调用点行为完全不变。
  */
 partial?:boolean};
const SAMPLE_KEY_SIZES=['1u','1.25u','1.5u','1.75u','2u','2.25u','2.75u','6.25u'];
const allowed=new Set<keyof Part>(['fit','layout','mounting','pin','stem']);
function resolveContext(context?:CheckContext){
 return {
  activeRules:context?.rules??rules,
  lookup:context?.lookup??catalogById,
  allParts:context?.parts??catalogParts,
  mustHave:required,
 };
}
export function check(slot:Slot,candidate:Part,selected:Selection,context?:CheckContext):Result{
 const {activeRules,lookup,allParts,mustHave}=resolveContext(context);
 if(candidate.slot!==slot)return {status:'incompatible',reason:'配件类别与安装槽位不匹配。',relatedPartIds:[candidate.id]};
 let unknown=false,warning='';const related=[candidate.id];const selectedLayout=lookup(selected.pcb)?.layout;
 if(slot!=='pcb'&&selectedLayout&&candidate.layout&&candidate.layout!==selectedLayout)return {status:'incompatible',reason:'该配件不适配当前配列，请先切换对应配列。',relatedPartIds:related};
 if(slot==='keycaps'){const expected=lookup(selected.pcb)?.layout;if(!expected||!candidate.layout||!candidate.coverage)unknown=true;else if(candidate.layout!==expected||!SAMPLE_KEY_SIZES.every(k=>candidate.coverage?.includes(k)))return {status:'incompatible',reason:'键帽未覆盖样板所需键位。',relatedPartIds:related}}
 const requiredPairs=demoRules.filter(r=>slot===r.source||slot===r.target);
 for(const pair of requiredPairs){const otherSlot=slot===pair.source?pair.target:pair.source;
  /**
   * 对方槽位还没选中时的处理：
   * - 默认（交互/整盘校验）：保持原有语义。必选槽位已空则 unknown，可选槽位跳过。
   * - partial（增量求解）：该约束此刻还无法判定，跳过，等对方装上后再校验，
   *   否则求解器从 pcb 开始逐个装配时会把自己误判成 unknown 而剪掉全部分支。
   */
  const selectionPair=lookup(selected[otherSlot]);
  if(!selectionPair){if(context?.partial)continue;if(!selected[otherSlot]&&!mustHave.includes(otherSlot))continue;unknown=true;continue}
  const other=selectionPair;const rule=activeRules.find(r=>r.source===pair.source&&r.target===pair.target);if(!rule||!rule.fields.length){unknown=true;continue}if(!pair.fields.every(field=>rule.fields.includes(field)))unknown=true;related.push(other.id);for(const name of rule.fields){if(!allowed.has(name as keyof Part)){unknown=true;continue}const field=name as keyof Part,x=candidate[field],y=other[field];if(x==null||y==null)unknown=true;else if(x!==y){const reason=rule.reason+'：与'+other.name+'的 '+name+' 规格不匹配。';if(rule.mismatchStatus==='warning'){warning=reason;continue}return {status:'incompatible',reason,relatedPartIds:related,suggestedPartIds:allParts.filter(p=>p.slot===slot&&p.id!==candidate.id&&p.fit===other.fit).map(p=>p.id)}}}}
 if(unknown)return {status:'unknown',reason:'部分适配资料或规则缺失，请自行确认。',relatedPartIds:related};
 if(warning)return {status:'warning',reason:warning,relatedPartIds:related};
 if((slot==='case_foam'||slot==='plate_foam')&&(candidate.foamThickness??0)>3)return {status:'warning',reason:'填充棉较厚，请留意内部空间。',relatedPartIds:related};
 return {status:'compatible',reason:candidate.isDemoData===false?'已通过当前商品适配规则。':'已通过演示样板适配规则。',relatedPartIds:related};
}
export function allResults(selected:Selection,context?:CheckContext){const {lookup}=resolveContext(context);return Object.entries(selected).flatMap(([slot,id])=>{const p=lookup(id);return p?[check(slot as Slot,p,selected,context)]:[]})}
