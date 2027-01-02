/* Independent listening player: does not write to quiz/learned storage. */
(() => {
  "use strict";
  const keyPrefix = "gijutsu-kousa-listening-v1-";
  const el = id => document.getElementById(id);
  const clean = t => String(t ?? "").replace(/<[^>]*>/g,"").replace(/\s+/g," ").trim();
  const spoken = text => clean(text)
    .replace(/HACCP/gi,"ハサップ").replace(/WHO/g,"ダブリューエイチオー")
    .replace(/SDGs/g,"エスディージーズ").replace(/mg\s*\/\s*L/gi,"ミリグラム毎リットル")
    .replace(/μg|µg/g,"マイクログラム").replace(/kcal/gi,"キロカロリー")
    .replace(/℃/g,"度").replace(/%/g,"パーセント").replace(/○/g,"まる").replace(/×/g,"ばつ")
    .replace(/適応機制/g,"てきおうきせい").replace(/閾値/g,"いきち")
    .replace(/腸炎ビブリオ/g,"ちょうえんビブリオ").replace(/鹹点心/g,"シエンティエンシン")
    .replace(/蝦醤/g,"シャーチャン").replace(/豆醤/g,"トウチャン").replace(/麺醤/g,"ミエンチャン")
    .replace(/腌漬/g,"イエンズー").replace(/上漿/g,"シャンチャン").replace(/掛糊/g,"グアフー")
    .replace(/卓袱/g,"しっぽく").replace(/油烹法/g,"ヨウポンファー");
  function dataFor(mode, questions, uncertain) {
    const common = mode === "common";
    return questions.map(q => {
      const group = common ? [q.year,q.session].filter(Boolean).join(" ") : `令和${q.year}年度`;
      const id = common ? `${group}:${q.number}` : q.id;
      const t = common ? {question:q.question,explanation:q.explanation} : window.GIJUTSU_LISTENING_TEXT?.[id];
      const answer = common ? q.answer : ({O:"○",X:"×",B:"○・×（両方）"})[q.answer];
      const explanation = clean(t?.explanation).replace(/^【正解[：:]\s*[○×]】\s*/,"");
      return {id,group,number:q.number,question:clean(t?.question),answer,explanation,visual:!!t?.visual,
        image:common?"":q.image, source:common?"参考解答":q.official?"公式解答":"参考解答", uncertain:!!uncertain?.has(id)};
    }).filter(q => q.question && q.answer)
      .sort((a,b)=>b.group.localeCompare(a.group,"ja",{numeric:true})||Number(a.number)-Number(b.number));
  }
  function open(mode, questions, back, uncertain) {
    const root = el("app");
    if (!root || el("listenPanel")) return;
    const all = dataFor(mode,questions,uncertain);
    if (!all.length) {alert("聞き流し用の問題を読み込めませんでした。再読み込みしてください。");return;}
    const common = mode === "common", title = common ? "専門調理師 共通問題" : "技術考査 過去問題";
    const key=keyPrefix+mode;
    let saved={};try{saved=JSON.parse(localStorage.getItem(key)||"{}")||{}}catch{}
    const settings={scope:typeof saved.scope==="string"?saved.scope:"",rate:Math.max(.65,Math.min(1.25,Number(saved.rate)||.9)),
      repeat:saved.repeat===true,voiceURI:typeof saved.voiceURI==="string"?saved.voiceURI:"",positions:saved.positions&&typeof saved.positions==="object"&&!Array.isArray(saved.positions)?saved.positions:{}};
    const groups=[...new Set(all.map(q=>q.group))];
    if(!groups.includes(settings.scope))settings.scope="";
    const listFor=scope=>scope?all.filter(q=>q.group===scope):all;
    const scopeKey=()=>settings.scope||"__all";
    let items=listFor(settings.scope),index=0;
    function resumePosition(){const position=settings.positions[scopeKey()]||{};const i=items.findIndex(q=>q.id===position.id);return i>=0?i:Math.max(0,Math.min(items.length-1,Number.isInteger(position.index)?position.index:0));}
    index=resumePosition();
    root.classList.remove("common-active");
    root.innerHTML=`<section class="card listen-panel" id="listenPanel">
      <button class="plain" id="listenBack" type="button">‹ 学習メニュー</button>
      <h2 id="listenTitle"></h2>
      <label class="listen-label" for="listenScope">再生範囲</label><select id="listenScope"></select>
      <div class="row listen-progress"><strong id="listenProgress"></strong><span id="listenStatus" role="status" aria-live="polite"></span></div>
      <progress id="listenBar" max="1" value="1" aria-label="現在の問題"></progress>
      <div class="listen-question"><div class="meta"><span id="listenMeta" class="pill"></span><span id="listenSource" class="pill"></span></div>
      <p id="listenQuestion"></p><p id="listenVisualNote" class="muted" hidden>図・写真を見て判断する問題です。</p>
      <img id="listenImage" alt="問題の原本画像" hidden><button class="plain" type="button" id="listenOriginal" hidden>問題画像を拡大する</button>
      <div id="listenAnswerBox" class="listen-answer" hidden><strong id="listenAnswer"></strong><p id="listenExplanation"></p><p class="muted" id="listenCaution" hidden></p></div></div>
      <div class="listen-controls"><button class="secondary" id="listenPrev">前へ</button><button class="primary" id="listenPlay">再生</button><button class="secondary" id="listenNext">次へ</button></div>
      <div class="listen-controls two"><button class="secondary" id="listenStop">停止</button><button class="secondary" id="listenReveal">正解を表示</button></div>
      <label class="listen-label" for="listenJump">再生する問題</label><select id="listenJump"></select>
      <label class="listen-label" for="listenVoice">日本語の読み上げ音声</label><div class="listen-voice"><select id="listenVoice"></select><button class="secondary" id="listenTest">試し聞き</button></div>
      <label class="listen-label" for="listenRate">読み上げ速度 <output id="listenRateLabel"></output></label><input type="range" id="listenRate" min=".65" max="1.25" step=".05">
      <label class="memory"><input type="checkbox" id="listenRepeat"> 最後まで再生したら繰り返す</label>
      <p class="muted listen-note" id="listenNote">問題の後に3秒待ってから正解を読み上げます。×の場合は理由も読み上げます。覚えた・正答率には反映しません。画面ロック・他のアプリへの切り替えでは停止します。</p>
      <p class="muted listen-note" id="listenDataNote"></p>
    </section>`;
    el("listenTitle").textContent=title+"・聞き流し学習";
    el("listenDataNote").textContent=common?"既存の参考解答・解説を読み上げます。":"画像から読み上げ用に文章化しています。令和5・6年度の解答は非公式の参考解答です。令和7年度は登録済みの公式解答、補足は学習用の参考解説です。原本も確認できます。";
    el("settingsButton")?.setAttribute("aria-expanded","false");
    window.scrollTo(0,0);
    const synth=window.speechSynthesis, supported=!!(synth&&typeof window.SpeechSynthesisUtterance==="function");
    const play=el("listenPlay"),prev=el("listenPrev"),next=el("listenNext"),jump=el("listenJump"),scope=el("listenScope"),voiceSelect=el("listenVoice"),rate=el("listenRate"),answerBox=el("listenAnswerBox");
    const option=(parent,value,label)=>{const o=document.createElement("option");o.value=value;o.textContent=label;parent.appendChild(o)};
    option(scope,"","全年度（"+all.length+"問）");groups.forEach(g=>option(scope,g,g+"（"+listFor(g).length+"問）"));scope.value=settings.scope;
    let playing=false,finished=false,closed=false,phase="ready",run=0,timer=null,watchdog=null,utterance=null,wake=null,voices=[];
    function save(){settings.positions[scopeKey()]={index,id:items[index].id};try{localStorage.setItem(key,JSON.stringify(settings))}catch{}}
    function setStatus(t){el("listenStatus").textContent=t;}
    function rebuild(){jump.replaceChildren();items.forEach((q,i)=>option(jump,String(i),q.group+" 第"+q.number+"問"));el("listenBar").max=items.length;}
    function render(hide=true){
      const q=items[index];el("listenProgress").textContent=(index+1)+" / "+items.length+" 問";el("listenBar").value=index+1;
      el("listenMeta").textContent=q.group+"　第"+q.number+"問";el("listenSource").textContent=q.source;el("listenQuestion").textContent=q.question;
      el("listenVisualNote").hidden=!q.visual;const im=el("listenImage");im.hidden=!(q.visual&&q.image);if(!im.hidden)im.src=q.image;else im.removeAttribute("src");
      el("listenOriginal").hidden=!q.image;
      el("listenAnswer").textContent=q.source+"："+q.answer;
      el("listenExplanation").textContent=q.explanation;el("listenExplanation").hidden=!q.explanation;
      const warning=el("listenCaution");warning.hidden=!q.uncertain;warning.textContent=q.uncertain?"参考判定に不確実性があります。原本と資料で確認してください。":"";
      if(hide)answerBox.hidden=true;
      el("listenReveal").textContent=answerBox.hidden?"正解を表示":"正解を隠す";
      prev.disabled=index===0;next.disabled=index===items.length-1;jump.value=String(index);
      play.textContent=playing?"一時停止":finished?"最初から再生":phase==="paused"?"再開":"再生";play.disabled=!supported;el("listenTest").disabled=!supported;save();
    }
    function refreshVoices(){
      if(!supported)return;voices=synth.getVoices().filter(v=>/^ja(?:[-_]|$)/i.test(v.lang));
      voices.sort((a,b)=>Number(!!b.localService)-Number(!!a.localService)||Number(!!b.default)-Number(!!a.default)||a.name.localeCompare(b.name,"ja"));
      voiceSelect.replaceChildren();option(voiceSelect,"","日本語音声（自動選択）");voices.forEach(v=>option(voiceSelect,v.voiceURI,v.name+(v.localService?"（端末）":"")));voiceSelect.value=voices.some(v=>v.voiceURI===settings.voiceURI)?settings.voiceURI:"";
    }
    function releaseWake(){const w=wake;wake=null;if(w)w.release().catch(()=>{});}
    function invalidate(cancel=true){
      run++;clearTimeout(timer);clearTimeout(watchdog);timer=watchdog=null;
      const active=playing||utterance;playing=false;utterance=null;if(cancel&&supported&&active)try{synth.cancel()}catch{}releaseWake();
    }
    function requestWake(){if(!navigator.wakeLock||document.visibilityState!=="visible")return;const token=run;
      navigator.wakeLock.request("screen").then(w=>{if(closed||token!==run||!playing){w.release().catch(()=>{});return;}wake=w;}).catch(()=>{});
    }
    function pause(message="一時停止中。再開するとこの問題の最初から読みます。"){invalidate();phase="paused";finished=false;setStatus(message);render(false);}
    function speak(text,done,token){
      if(closed||token!==run)return;
      const u=new window.SpeechSynthesisUtterance(spoken(text));u.lang="ja-JP";u.rate=settings.rate;
      const v=voices.find(v=>v.voiceURI===voiceSelect.value)||voices.find(v=>v.localService&&/kyoko|otoya|siri|日本語/i.test(v.name))||voices.find(v=>v.localService)||voices[0];if(v)u.voice=v;
      utterance=u;u.onend=()=>{if(closed||token!==run||utterance!==u)return;clearTimeout(watchdog);utterance=null;done();};
      u.onerror=()=>{if(!closed&&token===run&&utterance===u)pause("読み上げが止まりました。再開してください。");};
      watchdog=setTimeout(()=>{if(token===run&&utterance===u)pause("読み上げが止まりました。再開してください。");},Math.max(30000,text.length*450/settings.rate+12000));
      try{if(synth.paused)synth.resume();synth.speak(u)}catch{pause("読み上げを開始できませんでした。");}
    }
    function schedule(fn,ms,token){timer=setTimeout(()=>{timer=null;if(playing&&!closed&&run===token)fn()},ms);}
    function question(token){
      if(!playing||closed||run!==token)return;
      const q=items[index];phase="question";finished=false;render();setStatus("問題を読み上げ中");
      speak(q.group+"、第"+q.number+"問。"+(q.visual?"図または写真を画面で確認してください。":"")+q.question+" 正しいですか。",()=>{phase="wait";setStatus("3秒間、考えましょう");schedule(()=>answer(token),3000,token)},token);
    }
    function answer(token){
      const q=items[index];phase="answer";answerBox.hidden=false;el("listenReveal").textContent="正解を隠す";setStatus("正解・解説を読み上げ中");
      const verdict=q.answer==="○"?"まる。正しいです。":q.answer==="×"?"ばつ。誤りです。":"まる、ばつ、両方が正答です。";
      speak(q.source+"は、"+verdict+(q.explanation?"解説。"+q.explanation:"")+(q.uncertain?"参考判定なので、確認が必要です。":""),()=>schedule(()=>{
        if(index<items.length-1){index++;question(token)}else if(settings.repeat){index=0;question(token)}else{invalidate(false);finished=true;phase="ready";setStatus("全問の再生が完了しました");render(false)}
      },1200,token),token);
    }
    function begin(){if(!supported||closed)return;if(finished)index=0;invalidate();refreshVoices();playing=true;finished=false;question(run);requestWake();}
    function navigate(i){const resume=playing;invalidate();index=Math.max(0,Math.min(items.length-1,i));finished=false;phase="ready";setStatus("再生待ち");render();if(resume)begin();}
    scope.onchange=()=>{save();invalidate();settings.scope=scope.value;items=listFor(settings.scope);index=resumePosition();finished=false;phase="ready";rebuild();setStatus(supported?"再生待ち":"読み上げ非対応");render();};
    play.onclick=()=>playing?pause():begin();prev.onclick=()=>navigate(index-1);next.onclick=()=>navigate(index+1);jump.onchange=()=>navigate(Number(jump.value));
    el("listenStop").onclick=()=>{invalidate();finished=false;phase="ready";setStatus("停止中");render(false);};
    el("listenReveal").onclick=()=>{answerBox.hidden=!answerBox.hidden;el("listenReveal").textContent=answerBox.hidden?"正解を表示":"正解を隠す";};
    rate.value=String(settings.rate);function rateLabel(){el("listenRateLabel").textContent=settings.rate.toFixed(2)+"倍";}
    rate.oninput=()=>{settings.rate=Number(rate.value);rateLabel();save();};el("listenRepeat").checked=settings.repeat;el("listenRepeat").onchange=e=>{settings.repeat=e.target.checked;save();};
    voiceSelect.onchange=()=>{settings.voiceURI=voiceSelect.value;save();if(playing||utterance)pause("音声を変更しました。再開してください。");};
    el("listenTest").onclick=()=>{if(!supported)return;invalidate();finished=false;phase="paused";setStatus("試し聞き中");render(false);refreshVoices();speak("技術考査の聞き流し学習です。答えは、ばつ。誤りです。",()=>setStatus("試し聞き完了"),run);};
    el("listenOriginal").onclick=()=>{const q=items[index];if(q.image){el("zoomImg").src=q.image;el("original").showModal();}};
    function visibility(){if(document.visibilityState==="hidden"&&(playing||utterance))pause("画面を離れたため停止しました。再開してください。");}
    function pageHide(){invalidate();}
    function close(){closed=true;invalidate();document.removeEventListener("visibilitychange",visibility);window.removeEventListener("pagehide",pageHide);if(supported)synth.removeEventListener?.("voiceschanged",refreshVoices);back();}
    el("listenBack").onclick=close;document.addEventListener("visibilitychange",visibility);window.addEventListener("pagehide",pageHide);
    if(supported){refreshVoices();synth.addEventListener?.("voiceschanged",refreshVoices);setStatus("再生待ち");}else{setStatus("このブラウザは音声読み上げに対応していません");voiceSelect.disabled=true;rate.disabled=true;}
    rebuild();rateLabel();render();
  }
  window.GijutsuListening={open};
})();
