#!/usr/bin/env python3
"""Opens the built app in a real browser (headless Chrome, phone-sized) and checks what the other
tests cannot see: where things actually end up on the screen, and that real taps do what they should.

    python3 test/browser.test.py            # every screen of tools/screens.py, then the flows below
    python3 test/browser.test.py home add   # only the named screens or flows
    python3 test/browser.test.py --page old.html

Prints one line per check, "ok" or "FAIL", like the other tests. Uses the sample data and the fake
server of tools/preview_mock.js, so nothing real is read or changed. Needs google-chrome.

On every screen:
  - no script error while loading or after the screen's action
  - nothing scrolls sideways (the page, the sheet, any box), except the rows listed in SIDEWAYS
  - every button, link and field lies inside the screen's width
  - text fields, date and time fields have the app's rounded look (an unstyled one has square corners)
  - no button's label is cut off
  - nothing to tap is smaller than MIN_TAP pixels
"""
import json, pathlib, re, subprocess, sys, tempfile

root = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root / "tools"))
import screens  # noqa: E402

W, H = 390, 844
MIN_TAP = 30
# Boxes that are meant to scroll sideways (CSS selectors).
SIDEWAYS = []

# Runs before the app: collects script errors and every call to the (fake) server.
HEAD = r"""
window.__errs=[];window.__calls=[];
addEventListener("error",function(e){__errs.push(String(e.message||e))});
addEventListener("unhandledrejection",function(e){__errs.push("rejection: "+String(e.reason&&e.reason.message||e.reason))});
(function(){var f=window.fetch;window.fetch=function(u,o){
  var b={};try{b=JSON.parse(o.body);__calls.push(b)}catch(e){}
  // The sample server only answers; here it also keeps what is saved, so a reload shows the change.
  if(b.fn==="saveItem"&&b.arg&&b.arg.id){
    var it=IT.filter(function(x){return x.id===b.arg.id})[0];
    if(it)Object.assign(it,b.arg);else{it=Object.assign({},b.arg);delete it.create;IT.push(it)}
    return Promise.resolve({ok:true,json:function(){return Promise.resolve({ok:true,result:it})}});
  }
  return f.apply(this,arguments)}})();
"""

CHECK = r"""
function __vis(n){
  if(!n.getClientRects().length) return false;
  var cs=getComputedStyle(n); if(cs.visibility==="hidden"||Number(cs.opacity)===0) return false;
  var r=n.getBoundingClientRect(); return r.width>0&&r.height>0;
}
function __name(n){
  var t=(n.id?"#"+n.id:n.tagName.toLowerCase()+(n.className&&typeof n.className==="string"?"."+n.className.trim().split(/\s+/).join("."):""));
  var s=(n.textContent||n.placeholder||"").trim().replace(/\s+/g," ").slice(0,14);
  return t+(s?"「"+s+"」":"");
}
function __check(SIDEWAYS,MIN_TAP){
  var bad=[],vw=document.documentElement.clientWidth;
  __errs.forEach(function(e){bad.push("script error: "+e)});
  var allow=function(n){return SIDEWAYS.some(function(s){return n.closest(s)})};
  if(document.scrollingElement.scrollWidth>vw+1) bad.push("the page scrolls sideways ("+document.scrollingElement.scrollWidth+" > "+vw+")");
  Array.prototype.forEach.call(document.body.querySelectorAll("*"),function(n){
    if(!__vis(n)||allow(n)) return;
    var cs=getComputedStyle(n);
    if(/auto|scroll/.test(cs.overflowX)&&n.scrollWidth>n.clientWidth+1) bad.push(__name(n)+" scrolls sideways ("+n.scrollWidth+" > "+n.clientWidth+")");
  });
  Array.prototype.forEach.call(document.querySelectorAll("button,a[href],input,textarea,select"),function(n){
    if(!__vis(n)||allow(n)||n.type==="file"||n.type==="hidden") return;
    var r=n.getBoundingClientRect(),cs=getComputedStyle(n);
    if(r.left<-1||r.right>vw+1) bad.push(__name(n)+" is outside the screen (x "+Math.round(r.left)+"–"+Math.round(r.right)+" of "+vw+")");
    if((n.tagName==="TEXTAREA"||/^(text|url|date|time|search|password|tel|number)$/.test(n.type))&&parseFloat(cs.borderTopLeftRadius)<8) bad.push(__name(n)+" has no rounded corners (unstyled field?)");
    if(n.tagName==="BUTTON"&&cs.overflowX!=="visible"&&cs.textOverflow!=="ellipsis"){
      // the words themselves, not decoration: does any text reach past the button's own edge?
      var w=document.createTreeWalker(n,NodeFilter.SHOW_TEXT),t,cut=false;
      while((t=w.nextNode())){ if(!t.nodeValue.trim()||!__vis(t.parentElement)) continue; var g=document.createRange(); g.selectNodeContents(t); var q=g.getBoundingClientRect(); if(q.width&&(q.right>r.right+1||q.left<r.left-1)) cut=true; }
      if(cut) bad.push(__name(n)+" label is cut off");
    }
    if((n.tagName==="BUTTON"||n.tagName==="A")&&(r.height<MIN_TAP||r.width<MIN_TAP)) bad.push(__name(n)+" is small to tap ("+Math.round(r.width)+"×"+Math.round(r.height)+")");
  });
  return bad;
}
"""

# Real taps and typing, start to finish. Each is the body of an async function that returns a list of
# what went wrong (empty = fine). Helpers: $(id), sleep(ms), type(el, text), calls(fn), text(el), tapText(box, label).
FLOWS = {
    "flow_add_with_day": r"""
      $("add-btn").click(); await sleep(150);
      if(document.activeElement&&/INPUT|TEXTAREA/.test(document.activeElement.tagName)) bad.push("opening the add form put the cursor in a field (the keyboard would open)");
      type($("i-title"),"テストのお店"); $("i-more-btn").click(); await sleep(50);
      type($("i-plan"),"2026-12-19"); type($("i-plan-time"),"18:30");
      $("i-save").click(); await sleep(400);
      var c=calls("saveItem").filter(function(a){return a.title==="テストのお店"})[0];
      if(!c) bad.push("no save was sent for the new card");
      else if(c.plan!=="2026-12-19"||c.planTime!=="18:30"||c.create!==true) bad.push("the save lacks the day and time: "+JSON.stringify(c));
      if(!$("backdrop").hidden) bad.push("the sheet stayed open after saving");
      if($("pg-list").hidden) bad.push("the list is not shown after adding");
      var card=Array.prototype.filter.call(document.querySelectorAll(".card"),function(x){return x.textContent.indexOf("テストのお店")>=0})[0];
      if(!card) bad.push("the new card is not in the list");
      else if(!/12\/19.*18:30/.test(card.textContent)) bad.push("the new card does not show its day and time: "+card.textContent.slice(0,60));
    """,
    "flow_late_clear": r"""
      var row=document.querySelector("#hm-plans .nrow.late");
      if(!row){bad.push("home shows no passed plan");return bad}
      tapText(row,"日にちを消す"); await sleep(300);
      var c=calls("saveItem").pop();
      if(!c||c.id!=="a8"||c.plan!=="") bad.push("taking the day off was not sent: "+JSON.stringify(c));
      if(document.querySelector("#hm-plans .nrow.late")) bad.push("the passed plan is still on home");
    """,
    "flow_late_went": r"""
      var row=document.querySelector("#hm-plans .nrow.late");
      if(!row){bad.push("home shows no passed plan");return bad}
      tapText(row,"行った！"); await sleep(300);
      var c=calls("saveItem").pop();
      if(!c||c.id!=="a8"||c.done!==true||c.doneOn!=="2026-12-08") bad.push("going was not sent with the planned day: "+JSON.stringify(c));
      if($("backdrop").hidden||$("review-form").hidden) bad.push("it does not ask how it was");
    """,
    "flow_late_move": r"""
      var row=document.querySelector("#hm-plans .nrow.late");
      if(!row){bad.push("home shows no passed plan");return bad}
      tapText(row,"日を変える"); await sleep(200);
      if($("move-view").hidden) bad.push("the move sheet did not open");
      if($("move-date").value!=="2026-12-10") bad.push("the move sheet does not start from today: "+$("move-date").value);
      type($("move-date"),"2026-12-13"); $("move-save").click(); await sleep(300);
      var c=calls("saveItem").pop();
      if(!c||c.id!=="a8"||c.plan!=="2026-12-13") bad.push("the new day was not sent: "+JSON.stringify(c));
      if(!$("backdrop").hidden) bad.push("the sheet stayed open after moving");
      if(!/プラネタリウム/.test(text($("hm-plans"))+text($("hm-next")))) bad.push("the moved plan is not among the coming plans on home");
    """,
    "flow_sheet_closes": r"""
      $("add-btn").click(); await sleep(150);
      if($("backdrop").hidden){bad.push("the add sheet did not open");return bad}
      var x=document.querySelector("#sheet [data-close], #sheet .x, #sheet-close");
      var r=$("sheet").getBoundingClientRect();
      if(r.bottom>innerHeight+1||r.top<0) bad.push("the sheet does not fit the screen (y "+Math.round(r.top)+"–"+Math.round(r.bottom)+")");
      if(!x){bad.push("no close control found");return bad}
      x.click(); await sleep(150);
      if(!$("backdrop").hidden) bad.push("the close control did not close the sheet");
    """,
    "flow_tabs": r"""
      var tabs=["list","mem","gacha","home"];
      for(var i=0;i<tabs.length;i++){
        $("t-"+tabs[i]).click(); await sleep(120);
        var pg=$("pg-"+tabs[i]); if(!pg||pg.hidden) bad.push("tab "+tabs[i]+" does not show its page");
        var shown=Array.prototype.filter.call(document.querySelectorAll("[id^=pg-]"),function(p){return !p.hidden}).length;
        if(shown!==1) bad.push("with tab "+tabs[i]+", "+shown+" pages are shown at once");
      }
      var nav=$("t-home").getBoundingClientRect();
      if(nav.bottom>innerHeight+1||nav.top<innerHeight-140) bad.push("the bottom tabs are not at the bottom (y "+Math.round(nav.top)+"–"+Math.round(nav.bottom)+" of "+innerHeight+")");
    """,
}

FLOW_WRAP = r"""
<script>setTimeout(function(){(async function(){
  var bad=[];
  var $=function(i){return document.getElementById(i)},sleep=function(ms){return new Promise(function(r){setTimeout(r,ms)})};
  var type=function(el,v){el.value=v;el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}))};
  var calls=function(fn){return __calls.filter(function(c){return c.fn===fn}).map(function(c){return c.arg})};
  var text=function(el){return el&&!el.hidden?el.textContent:""};
  var tapText=function(box,label){var b=Array.prototype.filter.call(box.querySelectorAll("button"),function(x){return x.textContent.trim()===label})[0];if(b)b.click();else bad.push("no button「"+label+"」")};
  try{ %s }catch(e){bad.push("the flow stopped: "+(e&&e.message||e))}
  __errs.forEach(function(e){bad.push("script error: "+e)});
  return bad;
})().then(function(bad){parent.postMessage(JSON.stringify(bad),"*")})},600)</script>
"""


def run(html_text, tmp, name):
    """Loads the page in a phone-sized frame and returns what it reported (a list of problems)."""
    inner = tmp / f"{name}.html"
    inner.write_text(html_text, encoding="utf-8")
    outer = tmp / f"{name}.outer.html"
    outer.write_text(
        '<!doctype html><meta charset="utf-8"><body style="margin:0">'
        f'<iframe src="{inner.name}" style="width:{W}px;height:{H}px;border:0;display:block"></iframe>'
        '<pre id="result"></pre><script>addEventListener("message",function(e){'
        'document.getElementById("result").textContent=encodeURIComponent(e.data)})</script>', encoding="utf-8")
    dom = subprocess.run(["google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
                          "--window-size=800,1000", "--virtual-time-budget=8000", "--dump-dom", outer.resolve().as_uri()],
                         capture_output=True, text=True, timeout=180).stdout
    m = re.search(r'<pre id="result">([^<]*)</pre>', dom)
    if not m or not m.group(1):
        return ["the page reported nothing (it did not load, or stopped before the check)"]
    from urllib.parse import unquote
    return json.loads(unquote(m.group(1)))


def main(only):
    src = root / "index.html"
    if "--page" in only:  # another build of the page, e.g. to see that a known mistake is caught
        i = only.index("--page")
        src, only = pathlib.Path(only[i + 1]), only[:i] + only[i + 2:]
    page = src.read_text(encoding="utf-8")
    mock = screens.mock_for(page)
    fails = 0
    with tempfile.TemporaryDirectory() as d:
        tmp = pathlib.Path(d)
        size = None
        for name, action in screens.SCREENS.items():
            if only and name not in only:
                continue
            tail = ("<script>" + CHECK + "setTimeout(function(){var b;try{b=__check(%s,%d)}catch(e){b=['the check stopped: '+e.message]}"
                    "parent.postMessage(JSON.stringify(b.concat(['__size '+innerWidth+'x'+innerHeight])),'*')},1800)</script>"
                    % (json.dumps(SIDEWAYS), MIN_TAP))
            bad = run(screens.build(page, mock, action, head=HEAD, tail=tail), tmp, name)
            size = next((b for b in bad if b.startswith("__size ")), size)
            bad = sorted(set(b for b in bad if not b.startswith("__size ")))
            for b in bad:
                print(f"FAIL {name}: {b}")
            if not bad:
                print(f"ok   {name}: laid out inside the screen")
            fails += len(bad)
        if size != f"__size {W}x{H}" and not only:
            print(f"FAIL the screens were not checked at {W}x{H} but at {size}")
            fails += 1
        for name, body in FLOWS.items():
            if only and name not in only:
                continue
            bad = run(screens.build(page, mock, "", head=HEAD, tail=FLOW_WRAP % body), tmp, name)
            for b in bad:
                print(f"FAIL {name}: {b}")
            if not bad:
                print(f"ok   {name}")
            fails += len(bad)
    print(f"{fails} problem(s)")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
