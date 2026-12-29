import { CANVAS_LIMITS } from "@khizana/shared/host";
import { z } from "zod";

export const BOARD_CHANNEL = "khizana-board";

export const ELEMENT_STYLE_PROPS = [
  "font-size",
  "font-weight",
  "color",
  "background-color",
  "width",
  "height",
  "margin",
  "padding",
] as const;
export type ElementStyleProp = (typeof ELEMENT_STYLE_PROPS)[number];
export type ElementStyles = Readonly<Record<ElementStyleProp, string>>;

export const BOARD_MESSAGES = ["ready", "select", "clear", "html", "wheel", "key"] as const;
export type BoardMessageType = (typeof BOARD_MESSAGES)[number];
export const BOARD_MESSAGE = {
  ready: "ready",
  select: "select",
  clear: "clear",
  html: "html",
  wheel: "wheel",
  key: "key",
} as const satisfies Record<BoardMessageType, BoardMessageType>;

export const HOST_MESSAGES = ["mode", "select"] as const;
export type HostMessageType = (typeof HOST_MESSAGES)[number];
export const HOST_MESSAGE = { mode: "mode", select: "select" } as const satisfies Record<
  HostMessageType,
  HostMessageType
>;

/** Keys a board in element mode hands to the host, since focus inside the frame hides them. */
export const FORWARDED_KEYS = ["Escape", "Delete", "Backspace", "z", "Z", "y"] as const;

const PATH_CHARS = 2_000;
const LABEL_CHARS = 120;
const coordinate = z.number().finite();
const styleValue = z.string().max(LABEL_CHARS);
const computedShape = {
  "font-size": styleValue,
  "font-weight": styleValue,
  color: styleValue,
  "background-color": styleValue,
  width: styleValue,
  height: styleValue,
  margin: styleValue,
  padding: styleValue,
} as const satisfies Record<ElementStyleProp, z.ZodString>;

const elementSchema = z.object({
  path: z.string().max(PATH_CHARS),
  rect: z.object({ x: coordinate, y: coordinate, w: coordinate, h: coordinate }),
  crumbs: z.array(z.string().max(LABEL_CHARS)).max(PATH_CHARS),
  text: z.string().max(CANVAS_LIMITS.boardHtmlChars).nullable(),
  computed: z.object(computedShape),
});
export type SelectedElement = z.infer<typeof elementSchema>;

const boardMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal(BOARD_MESSAGE.ready) }),
  z.object({ type: z.literal(BOARD_MESSAGE.select), element: elementSchema }),
  z.object({ type: z.literal(BOARD_MESSAGE.clear) }),
  z.object({
    type: z.literal(BOARD_MESSAGE.html),
    html: z.string().max(CANVAS_LIMITS.contentMaxBytes),
  }),
  z.object({
    type: z.literal(BOARD_MESSAGE.wheel),
    dx: coordinate,
    dy: coordinate,
    ctrl: z.boolean(),
    cx: coordinate,
    cy: coordinate,
  }),
  z.object({
    type: z.literal(BOARD_MESSAGE.key),
    key: z.enum(FORWARDED_KEYS),
    meta: z.boolean(),
    shift: z.boolean(),
  }),
]);
export type BoardMessage = z.infer<typeof boardMessageSchema>;

const envelopeSchema = z.object({ ch: z.literal(BOARD_CHANNEL), token: z.string() });

/** The token a message claims, or null when it is not on the board channel at all. */
export function messageToken(data: unknown): string | null {
  const envelope = envelopeSchema.safeParse(data);
  return envelope.success ? envelope.data.token : null;
}

export function parseBoardMessage(data: unknown): BoardMessage | null {
  const parsed = boardMessageSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export type HostMessage =
  | { readonly type: typeof HOST_MESSAGE.mode; readonly editing: boolean }
  | { readonly type: typeof HOST_MESSAGE.select; readonly path: string | null };

const json = JSON.stringify;

/**
 * Runs inside a board frame in element mode. It reads its own nonce as the channel token, so
 * only this script (never the board's markup, which the nonce policy keeps from running) can
 * speak for the board. Element paths are `tag:index` steps from the body.
 */
export const BOARD_BRIDGE_SCRIPT = `(function(){
var CH=${json(BOARD_CHANNEL)},M=${json(BOARD_MESSAGE)},H=${json(HOST_MESSAGE)},PROPS=${json(ELEMENT_STYLE_PROPS)},KEYS=${json(FORWARDED_KEYS)};
var token=document.currentScript&&document.currentScript.nonce;
var editing=false,selected=null,typing=null;
function post(m){m.ch=CH;m.token=token;parent.postMessage(m,"*");}
function pathOf(el){var p=[];while(el&&el.nodeType===1&&el!==document.body){var i=0,s=el;while((s=s.previousElementSibling))i++;p.unshift(el.tagName.toLowerCase()+":"+i);el=el.parentElement;}return p.join("/");}
function elAt(path){if(!path)return null;var el=document.body,parts=path.split("/");for(var i=0;i<parts.length&&el;i++){el=el.children[Number(parts[i].split(":")[1])];}return el||null;}
function crumb(el){var c=el.tagName.toLowerCase();if(el.id)return c+"#"+el.id;if(el.classList.length)return c+"."+el.classList[0];return c;}
function describe(el){var crumbs=[],a=el;while(a&&a!==document.body){crumbs.unshift(crumb(a));a=a.parentElement;}
 var r=el.getBoundingClientRect(),cs=getComputedStyle(el),styles={};PROPS.forEach(function(p){styles[p]=cs.getPropertyValue(p);});
 return {path:pathOf(el),rect:{x:r.left,y:r.top,w:r.width,h:r.height},crumbs:crumbs,text:el.children.length===0?el.textContent:null,computed:styles};}
function report(){if(selected&&selected.isConnected)post({type:M.select,element:describe(selected)});}
function stopTyping(){if(!typing)return;var t=typing;typing=null;t.removeAttribute("contenteditable");post({type:M.html,html:document.body.innerHTML});report();}
function choose(el){stopTyping();selected=el&&el!==document.body&&el!==document.documentElement?el:null;if(selected)report();else post({type:M.clear});}
function startTyping(el){choose(el);typing=el;el.setAttribute("contenteditable","true");el.focus();el.addEventListener("blur",stopTyping,{once:true});}
window.addEventListener("message",function(e){if(e.source!==parent)return;var d=e.data;if(!d||d.ch!==CH||d.token!==token)return;
 if(d.type===H.mode){editing=!!d.editing;if(!editing){stopTyping();selected=null;}}
 if(d.type===H.select&&editing){choose(elAt(d.path));}});
document.addEventListener("click",function(e){if(!editing)return;e.preventDefault();e.stopPropagation();var t=e.target;if(typing&&typing.contains(t))return;if(t.nodeType===1)choose(t);},true);
document.addEventListener("dblclick",function(e){if(!editing)return;e.preventDefault();var t=e.target;if(t.nodeType===1&&t!==document.body)startTyping(t);},true);
document.addEventListener("keydown",function(e){if(!editing)return;
 if(typing){if(e.key==="Escape"){e.preventDefault();typing.blur();}return;}
 if(e.key==="Enter"&&selected){e.preventDefault();startTyping(selected);return;}
 if(KEYS.indexOf(e.key)<0)return;e.preventDefault();post({type:M.key,key:e.key,meta:e.metaKey||e.ctrlKey,shift:e.shiftKey});},true);
document.addEventListener("submit",function(e){e.preventDefault();},true);
document.addEventListener("wheel",function(e){if(!editing)return;e.preventDefault();post({type:M.wheel,dx:e.deltaX,dy:e.deltaY,ctrl:e.ctrlKey||e.metaKey,cx:e.clientX,cy:e.clientY});},{passive:false,capture:true});
window.addEventListener("scroll",report,true);window.addEventListener("resize",report);
document.addEventListener("DOMContentLoaded",function(){post({type:M.ready});});
})();`;
