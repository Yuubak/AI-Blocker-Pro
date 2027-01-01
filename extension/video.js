/* Explicit player ad-state assistance. Never seek, remove players, or modify media URLs. */
(function(g){
"use strict";
const ROOT=".html5-video-player,#movie_player,#shorts-player,.video-js,.jwplayer,[data-player]";
const PLAYER=".html5-video-player.ad-showing,.html5-video-player.ad-interrupting,#movie_player.ad-showing,#shorts-player.ad-showing,.video-js.vjs-ad-playing,.jwplayer.jw-flag-ads,.jwplayer.jw-flag-ad-playing,[data-ad-state='playing'][data-player]";
const SKIP=".ytp-ad-skip-button,.ytp-ad-skip-button-modern,.ytp-skip-ad-button,.videoAdUiSkipButton,.ytp-ad-skip-button-container button,.vjs-ad-skip-button,.ima-skip-button,.jw-skip.jw-skippable,[aria-label='Skip ad' i],[aria-label='Skip advertisement' i],[data-testid='skip-ad-button']";
const CLOSE=".ytp-ad-overlay-close-button,.ytp-ad-overlay-close-container button";
const AD_OVERLAY=".ytp-ad-overlay-container,.ytp-ad-image-overlay,.ytp-ad-text-overlay";
function visible(el){
  if(!el||el.disabled||el.getAttribute("aria-disabled")==="true"||!el.getClientRects().length)return false;
  const s=getComputedStyle(el);
  return s.visibility!=="hidden"&&s.display!=="none"&&s.pointerEvents!=="none"&&s.opacity!=="0";
}
function releaseVisual(v,r){
  if(r.masked&&v.style?.getPropertyValue("opacity")==="0"&&v.style.getPropertyPriority("opacity")==="important"){
    if(r.opacity)v.style.setProperty("opacity",r.opacity,r.opacityPriority);else v.style.removeProperty("opacity");
  }
}
function restore(v,r){
  if(v.muted===true&&r.changedMute)v.muted=r.muted;
  if(v.playbackRate===r.applied&&r.changedRate)v.playbackRate=r.rate;
  releaseVisual(v,r);
}
function controller(doc,onAction,now=()=>Date.now()){
  const records=new Map(),sessions=new Map(),overlayClicks=new WeakMap();
  function notify(action){try{onAction(action);}catch{}}
  function stop(){for(const [v,r] of records){try{restore(v,r);}catch{}}records.clear();sessions.clear();}
  function attempt(btn,history,kind){
    const t=now(),old=history.get(btn);
    // Some players reuse a button during consecutive ads or ignore an early click.
    // Bounded retries avoid busy clicking while letting a newly enabled control work.
    if(old&&old.count>=3&&t-old.last<5000)return;
    if(old&&t-old.last<850)return;
    history.set(btn,{last:t,count:old&&t-old.last<5000?old.count+1:1});
    try{btn.click();notify(kind);}catch{}
  }
  function tick(enabled,accelerate){
    if(!enabled){stop();return;}
    const active=new Map(),players=[...doc.querySelectorAll(PLAYER)],current=new Set(players);
    for(const p of sessions.keys())if(!current.has(p))sessions.delete(p);
    // Close explicitly named YouTube companion overlays without requiring a video ad.
    for(const overlay of doc.querySelectorAll(AD_OVERLAY)){
      const btn=[...overlay.querySelectorAll(CLOSE)].find(visible);
      if(btn)attempt(btn,overlayClicks,"overlay-close");
    }
    for(const p of players){
      if(!p.matches(PLAYER))continue;
      if(!sessions.has(p))sessions.set(p,new WeakMap());
      const history=sessions.get(p);
      const btn=[...p.querySelectorAll(SKIP)].find(visible);
      if(btn)attempt(btn,history,"skip");
      // A successful skip can end the ad synchronously; never touch the new content.
      if(!p.matches(PLAYER))continue;
      const videos=[...p.querySelectorAll("video")].filter(v=>v.isConnected&&!v.paused&&!v.ended);
      // If two videos play at once, a player-level flag alone cannot identify the
      // ad stream. Require a dedicated ad-video container or an explicit marker.
      for(const v of videos)if(videos.length===1||v.matches?.('[data-ad-video="true"],video.ima-ad-video')||v.closest?.('.ima-ad-container,.jw-ad-media'))active.set(v,p);
    }
    for(const [v,r] of records)if(!active.has(v)||!active.get(v).matches(PLAYER)){
      try{restore(v,r);}catch{}records.delete(v);
    }
    for(const [v,p] of active){
      if(!p.matches(PLAYER))continue;
      let r=records.get(v);
      if(!r){
        r={muted:v.muted,rate:v.playbackRate,changedMute:!v.muted,changedRate:false,applied:1,masked:false,opacity:v.style?.getPropertyValue("opacity")||"",opacityPriority:v.style?.getPropertyPriority("opacity")||""};
        records.set(v,r);
        if(!v.muted)v.muted=true;
        // Mask only ad video pixels, not the player or its skip controls.
        if(v.style){try{v.style.setProperty("opacity","0","important");r.masked=true;}catch{}}
        notify("identified");
      }
      // Never set currentTime, even for short advertisements; video duration can
      // be shared with the real program in server-side ad insertion.
      if(accelerate&&!r.changedRate&&Number.isFinite(v.duration)&&v.duration>0&&v.duration<600&&v.playbackRate===r.rate){
        try{v.playbackRate=4;r.changedRate=true;r.applied=4;}catch{}
      }
      if(!accelerate&&r.changedRate){try{if(v.playbackRate===r.applied)v.playbackRate=r.rate;}catch{}r.changedRate=false;}
    }
  }
  return {tick,stop};
}
g.AB_VIDEO={controller,restore,PLAYER,ROOT,SKIP,CLOSE,AD_OVERLAY};
if(typeof module!=="undefined")module.exports=g.AB_VIDEO;
})(globalThis);
