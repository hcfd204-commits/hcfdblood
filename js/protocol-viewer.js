/* ==========================================================================
   流程圖與完整規範查閱分頁（Requirement 5：點選流程圖節點即可查看對應註解）
   完整呈現「115年新竹市醫導會(12.23).drawio.pdf」P.1～P.5
   ========================================================================== */

(function () {
  let openNotes = new Set(['terms', 'note1']);
  let highlightedNote = null;

  const PROTOCOL_NOTES = [
    {
      id: 'terms',
      title: '名詞說明（P.2）',
      html: `
        <ol style="margin:0 0 0 20px;padding:0;">
          <li><strong>輸血合作醫院：</strong>與新竹市消防局協議之轄區內之急救責任醫院。</li>
          <li><strong>輸血認證 EMT-P：</strong>經到院前輸血訓練且通過認證之 EMT-P。</li>
        </ol>
      `
    },
    {
      id: 'note1',
      title: '＜註 1＞ 啟動輸血流程條件（P.2）',
      html: `
        <p style="margin-top:0;"><strong>一、現場人員評估傷患是否符合啟動指標，傷病患 ≧ 18 歲（符合下列條件至少一項）：</strong></p>
        <p><strong>（一）Trauma ABC score ≧ 2 分者（每項 1 分）：</strong></p>
        <ol style="margin:4px 0 10px 22px;padding:0;">
          <li>穿刺性傷害。</li>
          <li>到場時收縮壓 SBP ≦ 90 mmHg。</li>
          <li>到場時心律 HR ≧ 120 次/分。</li>
          <li>重點式外傷超音波 E-FAST 陽性（偵測腹腔或心包膜積血游離液體）。</li>
        </ol>
        <p><strong>（二）經評估無法於院前輕易控制出血之危急傷病患</strong>，例：膝關節以上截肢或兩處以上截肢傷、骨盆不穩定、出現出血性休克徵象之意識不清、軀幹或交界處（頸部、腋下、鼠蹊部）大出血、任何創傷機轉造成之夾困、壓砸、斷肢，現場指揮官判定現場加上送醫時間預期超過 30 分鐘以上方得以脫困者。</p>
        <p><strong>（三）現場指揮官判斷需要啟動之情況。</strong></p>
        <p style="margin-bottom:0;"><strong>二、</strong>符合上述啟動指標，現場人員須通報線上醫療指導醫師，<strong>經醫療指導醫師同意後，方可啟動</strong>。</p>
      `
    },
    {
      id: 'note2',
      title: '＜註 2＞ 通報指揮中心及派遣流程（P.2）',
      html: `
        <ol style="margin:0 0 0 20px;padding:0;">
          <li>傷患符合啟動指標時，由現場人員經線上方式向醫療指導醫師以 <strong>MIST 回報</strong>並取得同意後，方能通報指揮中心啟動到院前輸血流程。</li>
          <li>向指揮中心通報時，一併告知現場是否有輸血認證 EMT-P，以利指揮中心派遣：
            <ul>
              <li><strong>現場有輸血認證 EMT-P：</strong>指揮中心派遣至少一名就近分隊之 <strong>EMT-2 等級(含)以上人員</strong>駕駛公務載具前往輸血合作醫院領血後馳援現場。</li>
              <li><strong>現場無輸血認證 EMT-P：</strong>指揮中心派遣至少一名就近之 <strong>輸血認證 EMT-P 人員</strong>駕駛公務載具前往輸血合作醫院領血後馳援現場。</li>
            </ul>
          </li>
          <li>指揮中心接獲現場人員啟動輸血流程後，指定距離事故現場最近或是路程時間最短的輸血合作醫院為供血醫院，並通報醫院緊急備血，提供血品於到院前救護使用。</li>
          <li>藥品、醫材由緊急救護科採購並儲放於各分隊供緊急出勤使用，未購置完成前由領血人員填寫 <button type="button" class="btn btn-sm btn-outline" data-jump-tab="form1">附表1 器材領用/繳回表</button> 及 <button type="button" class="btn btn-sm btn-outline" data-jump-tab="form2">附表2 藥物領用/繳回表</button> 向供血醫院借用藥品及醫材，後續由新竹市消防局核銷費用。</li>
        </ol>
      `
    },
    {
      id: 'note3',
      title: '＜註 3＞ 領用血品與冷鏈雙重監測（P.3）',
      html: `
        <div class="alert alert-info" style="margin-bottom:10px;">
          <strong>領血六步驟：</strong>通報（中心通報合作醫院）→ 啟動（啟動院前緊急輸血）→ 領血（備血 LPR 兩單位）→ 檢查（確認血袋號碼/出庫時間並簽名）→ 保存（貼溫標貼紙入冰箱）→ 前往現場
        </div>
        <ol style="margin:0 0 0 20px;padding:0;">
          <li><strong>通報：</strong>啟動輸血流程時，指揮中心向輸血合作醫院提出「到院前緊急輸血」申請。</li>
          <li><strong>啟動：</strong>輸血合作醫院急診向該院血庫申請「非常緊急輸血」，急診立即通報血庫核發血品或由醫院血庫專線接獲指揮中心通報直接備血。</li>
          <li><strong>領血：</strong>
            <ul>
              <li>核發特定血品規格：<strong>O 型 Rh 陽性減白紅血球濃厚液 E 陰性、c 陰性（O+ LPR E(-)c(-)）2 單位</strong>。</li>
              <li>領血單：優先使用供血醫院自備之領血單；若醫院無自備領血單，則使用 <button type="button" class="btn btn-sm btn-outline" data-jump-tab="form6">附表6 緊急輸血領血單</button>，由 EMT 預填救護紀錄表單號供血庫核對出庫。</li>
              <li>領血位置：以供血醫院預先提供指定地點為原則。如有變動，則由指揮中心與該醫院確認協調。</li>
            </ul>
          </li>
          <li><strong>檢查：</strong>由出勤人員及護理師共同取出院內領血單或【附表6】，確認血袋號碼及出庫時間後於領用人欄位簽名，將上聯交予發血單位。並視需要填寫【附表1】及【附表2】領用器材、藥品及醫材。</li>
          <li><strong>保存及前往（冷鏈雙重監測必須同時達標）：</strong>
            <ul>
              <li><strong>第一道：</strong>血品貼附 <strong>BT10 血液專用不可逆溫標貼紙</strong>（按壓紅點啟動監測），目視判定正常未變色。</li>
              <li><strong>第二道：</strong>保冷箱內全程配置 <strong>DATALOG 數據溫度計</strong>，數據符合 <strong>2-10℃</strong> 規範並可匯出溫度曲線。</li>
              <li><strong style="color:var(--primary);">雙重指標若有一項異常，立即停止輸血流程。</strong></li>
            </ul>
          </li>
          <li>如後送醫院與供血醫院不同，由現場人員向指揮中心回報後送醫院，再由指揮中心專線通報供血醫院欲後送之醫院名稱，以利供血醫院血庫向捐血中心進行血品轉供作業。</li>
        </ol>
      `
    },
    {
      id: 'note4',
      title: '＜註 4＞ 藥品及醫材（P.4）',
      html: `
        <p style="margin:0;">一、至輸血合作醫院領血人員應攜帶 <button type="button" class="btn btn-sm btn-outline" data-jump-tab="form1">附表1 器材清單</button> 與 <button type="button" class="btn btn-sm btn-outline" data-jump-tab="form2">附表2 藥品清單</button> 之藥品及醫材。</p>
      `
    },
    {
      id: 'note5',
      title: '＜註 5＞ 血品輸注、不良反應急救與核銷繳回（P.4～P.5）',
      html: `
        <div class="alert alert-warning" style="margin-bottom:10px;">
          <strong>輸注六步驟：</strong>同意（說明適應症與風險）→ 管路（18G以上 IV 或骨針）→ 準備（輸血反應及傷情藥物）→ 確認（雙重核血與包裝確認）→ 備血（抽紫頭管註記資料）→ 輸注（注意流速、輸血反應與給藥）
        </div>
        <ol style="margin:0 0 0 20px;padding:0;">
          <li><strong>取得同意：</strong>確認患者符合輸血適應症，並線上取得醫療指導醫師同意以及患者本人同意。</li>
          <li><strong>輸血同意書：</strong>填寫 <button type="button" class="btn btn-sm btn-outline" data-jump-tab="form3">附表3 輸血同意書</button>。傷患清醒由本人簽名；意識不清有家屬由家屬簽；意識不清且現場無家屬時，依<strong>醫療法第 60 條與緊急避難原則</strong>由線上醫導授權優先搶救，到院後再由家屬補簽並將資料保存於緊急救護科。</li>
          <li><strong>管路：</strong>優先建立 18G(含)以上大型周邊靜脈留置針；若 IV 建立困難得依骨內針操作流程建立 IO。</li>
          <li><strong>準備：</strong>出勤人員應準備好處置輸血反應及現場傷情之藥物。</li>
          <li><strong>確認與雙重核血：</strong>填寫 <button type="button" class="btn btn-sm btn-outline" data-jump-tab="form4">附表4 傷患治療紀錄表</button>。共同核對需<strong>現場輸血認證 EMT-P 搭配至少一位 EMT-2 層級以上人員</strong>核對：傷患姓名、血品種類、血品血型、血袋號碼、有效期限，並確認包裝完整、有無變色、大型凝血塊或氣泡。</li>
          <li><strong>備血：</strong>輸血前使用「<strong>紫頭管（含 EDTA）</strong>」抽取備血檢體乙管，於管上註記患者姓名、身分證字號。</li>
          <li><strong>輸注：</strong>輸血速度建議為傷患可承受下之最高速度，環境及流速允許下使用輸血加溫器，密切監測輸血反應並給予體外保暖。</li>
          <li><strong>給藥與不良反應處置：</strong>
            <ul>
              <li>警訊：發熱(體溫升高≧1℃)、寒顫、全身蕁麻疹、臉部潮紅、呼吸困難、胸痛、下背痛或血壓驟降。</li>
              <li>急救三步驟：① 立即停止輸血，更換全新輸液套，以生理食鹽水緩慢滴注維持靜脈通暢；② 通報醫療指導醫師；③ 依醫囑給予院前自備急救藥物。</li>
            </ul>
          </li>
          <li><strong>時間限制：</strong>紅血球濃厚液留置室溫<strong>不超過 30 分鐘</strong>，原則上血品領出後要在 <strong>4 小時內輸畢</strong>，同一輸血器不宜使用超過 4 小時。</li>
          <li><strong>反應通知單：</strong>血品輸注後填寫 <button type="button" class="btn btn-sm btn-outline" data-jump-tab="form5">附表5 輸血反應通知單</button>，到院後與接收醫院交接。</li>
          <li><strong>血品核銷及繳回：</strong>
            <ul>
              <li><strong>後送供血醫院：</strong>空血袋、紫頭管（到院改填病歷號）、附表3/4/5、附表6下聯交急診繳回血庫；器材、未用藥耗材、附表1/2繳回急診。</li>
              <li><strong>後送不同醫院：</strong>指揮中心通知血品轉供；空血袋、紫頭管、附表3/4/5、附表6下聯交<strong>接收醫院急診</strong>；器材、未用藥耗材、附表1/2繳回<strong>供血醫院急診</strong>。</li>
              <li><strong>未使用血品：</strong>已離院前往現場→連同傷患後送受血醫院依轉供入庫；未離院且保冷無中斷 &lt;30 分→由供血醫院回收。最終權責尊重血庫決定。</li>
              <li><strong>存查期限：</strong>【附表6】下聯採拍照（或PDF歸檔）於救護科存查，<strong>保存七年</strong>。</li>
            </ul>
          </li>
        </ol>
      `
    },
    {
      id: 'note6',
      title: '＜註 6＞ 後送原則（P.5）',
      html: `
        <ol style="margin:0 0 0 20px;padding:0;">
          <li>傷患後送時，<strong>優先送回「供血醫院」</strong>為原則，確保後續輸血與醫療處置之連貫性。</li>
          <li>若遇特殊緊急狀況，仍可視現場救護需求將傷患先後送至其他適當之責任醫院，後續再進行血品轉供作業。</li>
        </ol>
      `
    }
  ];

  function render() {
    const container = document.getElementById('panel-protocol');
    if (!container) return;

    const accordionsHtml = PROTOCOL_NOTES.map((n) => {
      const isOpen = openNotes.has(n.id);
      const isHigh = highlightedNote === n.id;
      return `
        <div class="note-accordion ${isOpen ? 'open' : ''} ${isHigh ? 'highlighted' : ''}" id="protocol-acc-${n.id}">
          <button type="button" class="note-acc-head" data-toggle-note="${n.id}">
            <span>${n.title}</span>
            <span>${isOpen ? '▲ 收合' : '▼ 展開'}</span>
          </button>
          <div class="note-acc-body">${n.html}</div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">📋 新竹市到院前輸血流程圖（P.1 互動點選版）</h2>
            <p class="card-subtitle">點擊流程圖中任一個方塊，下方即自動展開並跳轉至對應之詳細規範（註 1～註 6）</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-emerald" data-return-guide="">⬅ 返回步驟指引</button>
            <button type="button" class="btn btn-sm btn-outline" id="btn-expand-all-notes">展開全部註解</button>
            <button type="button" class="btn btn-sm btn-outline" id="btn-collapse-all-notes">全部收合</button>
          </div>
        </div>
        <div class="card-body">
          <div class="flowchart-wrap">
            <div class="fc-node fc-start" data-fc-target="terms">創傷案件</div>
            <div class="fc-arrow">↓</div>
            <div class="fc-node fc-decision" data-fc-target="note1">
              符合啟動輸血流程條件（註 1）？<br>
              <span style="font-size:0.78rem;font-weight:500;color:var(--slate-600);">（否 → 常規救護流程 → 車內照護）</span>
            </div>
            <div class="fc-arrow">↓ 是</div>
            <div class="fc-node" data-fc-target="note2">
              現場人員通報指揮中心啟動輸血流程<br>並由指揮中心指定及通報輸血合作醫院備血（註 2）
            </div>
            <div class="fc-arrow">↓</div>
            <div class="fc-node fc-decision" data-fc-target="note2">現場是否有輸血認證 EMT-P？</div>
            <div class="fc-arrow">↙ 否　　　　　　　　是 ↘</div>
            <div class="fc-branch-row">
              <div>
                <div class="fc-branch-label">【否】現場無認證 EMT-P</div>
                <div class="fc-node" data-fc-target="note3" style="width:100%;">
                  加派至少一名<strong>輸血認證 EMT-P</strong><br>前往輸血合作醫院領用血品（註 3）
                </div>
              </div>
              <div>
                <div class="fc-branch-label">【是】現場有認證 EMT-P</div>
                <div class="fc-node" data-fc-target="note3" style="width:100%;">
                  加派至少一名<strong>EMT-2 等級(含)以上</strong><br>前往輸血合作醫院領用血品（註 3）
                </div>
              </div>
            </div>
            <div class="fc-arrow">↘　　　　　　　　↙</div>
            <div class="fc-node" data-fc-target="note4">攜帶血品、藥品及醫材（註 4）前往現場</div>
            <div class="fc-arrow">↓</div>
            <div class="fc-node" data-fc-target="note5">給予血品輸注（註 5）</div>
            <div class="fc-arrow">↓</div>
            <div class="fc-branch-row" style="align-items:center;">
              <div class="fc-node" data-fc-target="note6" style="width:100%;border-style:dashed;">
                後送適當醫院（註 6）<br><span style="font-size:0.78rem;font-weight:500;">優先送回「供血醫院」</span>
              </div>
              <div class="fc-node fc-end" data-fc-target="note5" style="width:100%;">車內照護與到院交接核銷</div>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">📖 流程規範全文對照（名詞說明、註 1～註 6）</h2>
        </div>
        <div class="card-body">
          ${accordionsHtml}
        </div>
      </div>
    `;
  }

  document.addEventListener('click', (e) => {
    const fcNode = e.target.closest('[data-fc-target]');
    if (fcNode) {
      const targetId = fcNode.dataset.fcTarget;
      openNotes.add(targetId);
      highlightedNote = targetId;
      render();
      const el = document.getElementById(`protocol-acc-${targetId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const toggleBtn = e.target.closest('[data-toggle-note]');
    if (toggleBtn) {
      const id = toggleBtn.dataset.toggleNote;
      if (openNotes.has(id)) openNotes.delete(id);
      else openNotes.add(id);
      highlightedNote = id;
      render();
      return;
    }

    if (e.target.id === 'btn-expand-all-notes') {
      PROTOCOL_NOTES.forEach((n) => openNotes.add(n.id));
      render();
      return;
    }
    if (e.target.id === 'btn-collapse-all-notes') {
      openNotes.clear();
      highlightedNote = null;
      render();
    }
  });

  window.ProtocolViewer = { render };
})();
