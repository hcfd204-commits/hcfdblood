/* ==========================================================================
   現場步驟導引模組（Requirement 1：一步一步帶領操作、防呆警示、計時器、MIST）
   ========================================================================== */

(function () {
  let timerInterval = null;

  function escHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function calcAbcScore(g) {
    return (
      (g.abcPenetrating ? 1 : 0) +
      (g.abcSbp90 ? 1 : 0) +
      (g.abcHr120 ? 1 : 0) +
      (g.abcEfast ? 1 : 0)
    );
  }

  function calcShockIndex(s) {
    const pre = s.form4.vitals.pre;
    const sbp = parseFloat(pre.sbp);
    const hr = parseFloat(pre.hr);
    if (!sbp || !hr || sbp <= 0) return null;
    return +(hr / sbp).toFixed(2);
  }

  function buildMistText(s) {
    const sh = s.shared;
    const g = s.guide;
    const pre = s.form4.vitals.pre;
    const abc = calcAbcScore(g);
    const si = calcShockIndex(s);
    const mechList = HSINCHU_CONFIG.traumaMechanisms
      .filter((m) => s.form4.mechanisms[m.id])
      .map((m) => (m.id === 'other' && s.form4.mechanismOther ? `其他(${s.form4.mechanismOther})` : m.label));

    return [
      `【新竹市消防局 到院前輸血啟動 MIST 回報】`,
      `案號：${sh.caseNo || '（待填）'}｜出勤分隊：${sh.dispatchUnit || '（待填）'}`,
      `傷患：${sh.patientGender || '不詳'} / ${sh.patientAge ? sh.patientAge + '歲' : '年齡不詳'}（${g.ageOver18 ? '已確認≧18歲' : '請確認≧18歲'}）`,
      `M (機轉)：${mechList.length ? mechList.join('、') : '嚴重創傷'}`,
      `I (傷情/啟動條件)：ABC Score = ${abc} 分${abc >= 2 ? '（符合≧2）' : ''}${g.uncontrolledBleeding ? '、無法輕易控制大出血/預期脫困+送醫>30分' : ''}${g.commanderDecision ? '、現場指揮官判定啟動' : ''}`,
      `S (生命徵象)：BP ${pre.sbp || '--'}/${pre.dbp || '--'} mmHg、HR ${pre.hr || '--'} 次/分${si !== null ? `（SI=${si}）` : ''}、RR ${pre.rr || '--'}、SpO2 ${pre.spo2 || '--'}%、體溫 ${pre.temp || '--'}℃`,
      `T (處置與派遣)：請求線上醫療指導醫師授權啟動到院前緊急輸血（O+ LPR E(-)c(-) 2U）；現場${g.hasCertEmtpOnScene === 'yes' ? '【有】輸血認證EMT-P，建議指揮中心加派EMT-2以上領血' : '【無】輸血認證EMT-P，建議指揮中心加派輸血認證EMT-P領血後馳援'}。`
    ].join('\n');
  }

  function formatElapsed(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const sec = totalSec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  function getStepCompletion(s) {
    const g = s.guide;
    const abc = calcAbcScore(g);
    const step1 = g.ageOver18 && (abc >= 2 || g.uncontrolledBleeding || g.commanderDecision) && g.mdApproved;
    const step2 = Boolean(s.shared.supplyHospital);
    const step3 = g.bt10Normal && g.datalogNormal && Boolean(s.form6.barcode1);
    const step4 =
      g.preChecks.consentDone &&
      g.preChecks.ivIoDone &&
      g.preChecks.drugsReady &&
      g.preChecks.dualVerifyDone &&
      s.form4.purpleTube3ml &&
      s.form4.purpleTubeLabeled;
    const step5 = Boolean(s.form4.bags[0].startTime);
    const step6 = Boolean(s.form4.arriveErTime);
    return [step1, step2, step3, step4, step5, step6];
  }

  function render() {
    const container = document.getElementById('panel-guide');
    if (!container) return;

    const s = AppState.get();
    const g = s.guide;
    const abc = calcAbcScore(g);
    const si = calcShockIndex(s);
    const criteriaMet = g.ageOver18 && (abc >= 2 || g.uncontrolledBleeding || g.commanderDecision);
    const doneArr = getStepCompletion(s);
    const tempVal = parseFloat(g.datalogTemp);
    const tempInvalid = g.datalogTemp !== '' && (isNaN(tempVal) || tempVal < 2 || tempVal > 10);

    const sameHospital =
      !s.shared.supplyHospital ||
      !s.shared.receiveHospital ||
      s.shared.supplyHospital.trim() === s.shared.receiveHospital.trim();

    const stepTitles = [
      '1.啟動評估',
      '2.通報派遣',
      '3.領血冷鏈',
      '4.輸血前檢核',
      '5.輸注計時',
      '6.到院繳回'
    ];

    const stepperHtml = stepTitles
      .map((title, i) => {
        const num = i + 1;
        const cls = g.currentStep === num ? 'current' : doneArr[i] ? 'done' : '';
        return `
          <button type="button" class="step-pill ${cls}" data-guide-step="${num}">
            <span class="step-num">${doneArr[i] ? '✓' : num}</span>
            <span class="step-name">${title}</span>
          </button>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="stepper-progress">${stepperHtml}</div>

      <!-- ==================== STEP 1 ==================== -->
      <div class="card guide-step-card ${g.currentStep === 1 ? 'active' : ''}">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">Step 1｜啟動條件評估（註 1）</h2>
            <p class="card-subtitle">確認 ≧ 18 歲並符合任一啟動指標，經 MIST 回報線上醫導同意後啟動</p>
          </div>
          <span class="badge badge-scene">現場組</span>
        </div>
        <div class="card-body">
          <div class="score-dashboard">
            <div class="score-tile ${abc >= 2 ? 'triggered' : ''}">
              <div class="score-label">Trauma ABC Score</div>
              <div class="score-value">${abc} / 4 分</div>
              <div class="score-desc">${abc >= 2 ? '⚠️ ≧ 2 分，符合啟動指標！' : '達 2 分即符合啟動指標'}</div>
            </div>
            <div class="score-tile ${si !== null && si >= 1.0 ? 'triggered' : ''}">
              <div class="score-label">休克指數 SI (HR ÷ SBP)</div>
              <div class="score-value">${si !== null ? si : '--'}</div>
              <div class="score-desc">${si !== null && si >= 1.0 ? '⚠️ SI ≧ 1.0，高度休克警訊' : '輸入下方 BP / HR 自動計算'}</div>
            </div>
            <div class="score-tile ${criteriaMet && g.mdApproved ? 'ok' : criteriaMet ? 'triggered' : ''}">
              <div class="score-label">啟動資格判定</div>
              <div class="score-value" style="font-size:1.15rem;">
                ${criteriaMet && g.mdApproved ? '✅ 已獲醫導授權啟動' : criteriaMet ? '📞 符合條件，請報醫導' : '評估中'}
              </div>
              <div class="score-desc">${g.ageOver18 ? '已確認傷患 ≧ 18 歲' : '請先勾選確認傷患 ≧ 18 歲'}</div>
            </div>
          </div>

          <div class="section-heading">1. 必要前提與快速生命徵象（同步至附表4輸血前）</div>
          <div class="check-grid mb-12">
            <label class="check-card ${g.ageOver18 ? 'checked' : ''}">
              <input type="checkbox" data-guide-bool="ageOver18" ${g.ageOver18 ? 'checked' : ''}>
              <span class="check-card-text"><strong>傷病患年齡 ≧ 18 歲</strong><small>本流程適用 18 歲(含)以上創傷傷病患</small></span>
            </label>
          </div>

          <div class="form-grid mb-12">
            <div class="field">
              <label>到場收縮壓 SBP (mmHg)</label>
              <input type="number" inputmode="numeric" placeholder="例：78" value="${s.form4.vitals.pre.sbp}" data-guide-pre-vital="sbp">
            </div>
            <div class="field">
              <label>到場舒張壓 DBP (mmHg)</label>
              <input type="number" inputmode="numeric" placeholder="例：48" value="${s.form4.vitals.pre.dbp}" data-guide-pre-vital="dbp">
            </div>
            <div class="field">
              <label>到場心率 HR (次/分)</label>
              <input type="number" inputmode="numeric" placeholder="例：132" value="${s.form4.vitals.pre.hr}" data-guide-pre-vital="hr">
            </div>
            <div class="field">
              <label>SpO₂ (%)</label>
              <input type="number" inputmode="numeric" placeholder="例：94" value="${s.form4.vitals.pre.spo2}" data-guide-pre-vital="spo2">
            </div>
          </div>

          <div class="section-heading">2. Trauma ABC Score（每項 1 分，≧ 2 分即符合）</div>
          <div class="check-grid mb-12">
            <label class="check-card ${g.abcPenetrating ? 'checked-danger' : ''}">
              <input type="checkbox" data-guide-abc="abcPenetrating" ${g.abcPenetrating ? 'checked' : ''}>
              <span class="check-card-text"><strong>1. 穿刺性傷害</strong><small>+1 分（同步勾選附表4）</small></span>
            </label>
            <label class="check-card ${g.abcSbp90 ? 'checked-danger' : ''}">
              <input type="checkbox" data-guide-abc="abcSbp90" ${g.abcSbp90 ? 'checked' : ''}>
              <span class="check-card-text"><strong>2. 到場時收縮壓 SBP ≦ 90 mmHg</strong><small>+1 分（輸入SBP≦90會自動提示）</small></span>
            </label>
            <label class="check-card ${g.abcHr120 ? 'checked-danger' : ''}">
              <input type="checkbox" data-guide-abc="abcHr120" ${g.abcHr120 ? 'checked' : ''}>
              <span class="check-card-text"><strong>3. 到場時心律 HR ≧ 120 次/分</strong><small>+1 分（輸入HR≧120會自動提示）</small></span>
            </label>
            <label class="check-card ${g.abcEfast ? 'checked-danger' : ''}">
              <input type="checkbox" data-guide-abc="abcEfast" ${g.abcEfast ? 'checked' : ''}>
              <span class="check-card-text"><strong>4. E-FAST 超音波陽性</strong><small>偵測腹腔或心包膜積血游離液體（+1 分）</small></span>
            </label>
          </div>

          <div class="section-heading">3. 其他符合啟動條件（符合至少一項即可）</div>
          <div class="check-grid mb-12">
            <label class="check-card ${g.uncontrolledBleeding ? 'checked-danger' : ''}">
              <input type="checkbox" data-guide-bool="uncontrolledBleeding" ${g.uncontrolledBleeding ? 'checked' : ''}>
              <span class="check-card-text"><strong>無法於院前輕易控制出血之危急傷病患</strong><small>膝上/兩處以上截肢、骨盆不穩、休克意識不清、軀幹/交界處(頸/腋/鼠蹊)大出血、夾困/壓砸/斷肢預期現場+送醫 &gt; 30 分鐘</small></span>
            </label>
            <label class="check-card ${g.commanderDecision ? 'checked-danger' : ''}">
              <input type="checkbox" data-guide-bool="commanderDecision" ${g.commanderDecision ? 'checked' : ''}>
              <span class="check-card-text"><strong>現場指揮官判斷需要啟動之情況</strong><small>註1(三)</small></span>
            </label>
          </div>

          <div class="section-heading">
            <span>4. 線上醫療指導醫師 MIST 回報與授權</span>
            <button type="button" class="btn btn-sm btn-blue" id="btn-copy-mist">📋 一鍵複製 MIST 回報稿</button>
          </div>
          <div class="mist-box mb-12" id="mist-preview-box">${escHtml(buildMistText(s))}</div>

          <div class="check-grid">
            <label class="check-card ${g.mdApproved ? 'checked' : ''}">
              <input type="checkbox" data-guide-bool="mdApproved" ${g.mdApproved ? 'checked' : ''}>
              <span class="check-card-text"><strong>已以 MIST 回報線上醫療指導醫師並取得啟動同意</strong><small>未取得線上醫導同意前不得啟動輸血流程（同步勾選附表4、附表6授權）</small></span>
            </label>
          </div>

          <div class="guide-footer-nav">
            <button type="button" class="btn btn-outline" data-jump-tab="protocol" data-from-step="1">📋 查看流程總覽</button>
            <button type="button" class="btn btn-primary btn-lg" data-guide-step="2">下一步：通報派遣 ➜</button>
          </div>
        </div>
      </div>

      <!-- ==================== STEP 2 ==================== -->
      <div class="card guide-step-card ${g.currentStep === 2 ? 'active' : ''}">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">Step 2｜通報指揮中心與雙軌派遣（註 2）</h2>
            <p class="card-subtitle">回報現場有無認證 EMT-P，由中心指定最近供血醫院備血</p>
          </div>
          <span class="badge badge-pickup">雙軌分工</span>
        </div>
        <div class="card-body">
          <div class="section-heading">現場是否有「輸血認證 EMT-P」？</div>
          <div class="check-grid mb-12">
            <label class="check-card ${g.hasCertEmtpOnScene === 'yes' ? 'checked' : ''}">
              <input type="radio" name="hasCertEmtp" value="yes" ${g.hasCertEmtpOnScene === 'yes' ? 'checked' : ''}>
              <span class="check-card-text"><strong>是，現場已有輸血認證 EMT-P</strong></span>
            </label>
            <label class="check-card ${g.hasCertEmtpOnScene === 'no' ? 'checked-danger' : ''}">
              <input type="radio" name="hasCertEmtp" value="no" ${g.hasCertEmtpOnScene === 'no' ? 'checked' : ''}>
              <span class="check-card-text"><strong>否，現場無輸血認證 EMT-P</strong></span>
            </label>
          </div>

          <div class="note-subtle ${g.hasCertEmtpOnScene === 'no' ? 'note-subtle-warn' : ''}">
            <strong>派遣指令：</strong>${
              g.hasCertEmtpOnScene === 'yes'
                ? '加派至少 1 名 <strong>EMT-2(含)以上人員</strong>前往供血醫院領血馳援。'
                : '加派至少 1 名 <strong>輸血認證 EMT-P</strong> 前往供血醫院領血並馳援執行輸注。'
            }
          </div>

          <div class="form-grid mb-12">
            <div class="field">
              <label>指揮中心指定之供血責任醫院</label>
              <input type="text" list="hospital-datalist" value="${s.shared.supplyHospital}" data-shared-field="supplyHospital" placeholder="選擇或輸入供血醫院">
            </div>
            <div class="field">
              <label>領血分隊 / 單位</label>
              <select data-unit-select="pickupUnit">
                <option value="">請選擇單位</option>
                ${HSINCHU_CONFIG.unitPresets
                  .map((u) => `<option value="${u}" ${s.shared.pickupUnit === u && !s.shared.pickupUnitIsOther ? 'selected' : ''}>${u}</option>`)
                  .join('')}
                <option value="__OTHER__" ${s.shared.pickupUnitIsOther || (s.shared.pickupUnit && !HSINCHU_CONFIG.unitPresets.includes(s.shared.pickupUnit)) ? 'selected' : ''}>其他（手動輸入）</option>
              </select>
              <input type="text" class="unit-other-input" data-unit-other="pickupUnit" value="${escHtml(s.shared.pickupUnitIsOther || (s.shared.pickupUnit && !HSINCHU_CONFIG.unitPresets.includes(s.shared.pickupUnit)) ? s.shared.pickupUnit : '')}" placeholder="請輸入其他領血單位" style="display:${s.shared.pickupUnitIsOther || (s.shared.pickupUnit && !HSINCHU_CONFIG.unitPresets.includes(s.shared.pickupUnit)) ? 'block' : 'none'};margin-top:6px;">
            </div>
            <div class="field">
              <label>出勤領血人員</label>
              <input type="text" value="${s.shared.pickupEmt}" data-shared-field="pickupEmt" placeholder="領血 EMT 姓名">
            </div>
          </div>

          <div class="note-subtle">
            <strong>器材／藥品備註：</strong>分隊未自備公發藥材時，由領血人員填寫【附表1】【附表2】向供血醫院借用。
          </div>

          <div class="flex-between">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-blue btn-sm" data-jump-tab="form6" data-from-step="2">前往【附表6 領血單】</button>
              <button type="button" class="btn btn-outline btn-sm" data-jump-tab="form1" data-from-step="2">前往【附表1 器材】</button>
              <button type="button" class="btn btn-outline btn-sm" data-jump-tab="form2" data-from-step="2">前往【附表2 藥物】</button>
            </div>
          </div>

          <div class="guide-footer-nav">
            <button type="button" class="btn btn-outline" data-guide-step="1">⬅ 上一步</button>
            <button type="button" class="btn btn-primary btn-lg" data-guide-step="3">下一步：領血冷鏈 ➜</button>
          </div>
        </div>
      </div>

      <!-- ==================== STEP 3 ==================== -->
      <div class="card guide-step-card ${g.currentStep === 3 ? 'active' : ''}">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">Step 3｜領血與冷鏈雙重監測（註 3）</h2>
            <p class="card-subtitle">核發規格：<strong>O+ LPR E(-)c(-) × 2 單位</strong>｜冷鏈須同時符合 BT10 與 2~10℃</p>
          </div>
          <span class="badge badge-pickup">領血組</span>
        </div>
        <div class="card-body">
          <div class="note-subtle">
            <strong>領血單：</strong>優先使用醫院自備領血單；若無則填 <button type="button" class="link-inline-btn" data-jump-tab="form6" data-from-step="3">【附表6 領血單】</button>，上聯交發血單位。
          </div>

          <div class="form-grid mb-12">
            <div class="field">
              <label>血袋號碼 ①（自動連動附表6與附表4）</label>
              <input type="text" value="${s.form6.barcode1}" data-sync-barcode="1" placeholder="掃描或輸入第1袋條碼">
            </div>
            <div class="field">
              <label>血袋號碼 ②（自動連動附表6與附表4）</label>
              <input type="text" value="${s.form6.barcode2}" data-sync-barcode="2" placeholder="掃描或輸入第2袋條碼">
            </div>
            <div class="field">
              <label>血庫領血出庫時間（24小時制）</label>
              <div class="input-with-btn">
                <input type="text" inputmode="numeric" maxlength="5" class="time24-input" placeholder="HH:mm" value="${escHtml(s.form6.issueTime)}" data-form6-field="issueTime">
                <button type="button" class="btn btn-sm btn-outline" data-fill-now="form6.issueTime">現在</button>
              </div>
            </div>
          </div>

          <div class="section-heading">❄️ 冷鏈雙重監測機制（須同時達標！任一異常立即停止輸血）</div>
          ${
            tempInvalid
              ? `<div class="alert alert-danger">
                   <div class="alert-title">🚨 冷鏈溫度異常警告！</div>
                   DATALOG 讀值為 <strong>${g.datalogTemp}℃</strong>，超出 <strong>2~10℃</strong> 規範！依流程規定<strong>立即停止輸血流程</strong>！
                 </div>`
              : ''
          }
          <div class="check-grid mb-12">
            <label class="check-card ${g.bt10Normal ? 'checked' : ''}">
              <input type="checkbox" data-guide-bool="bt10Normal" ${g.bt10Normal ? 'checked' : ''}>
              <span class="check-card-text"><strong>第一道：BT10 溫標貼紙已按壓啟動且顯示正常（未變色）</strong><small>紅點啟動後，右側雙色條維持「黃＋藍」為正常；若全變藍表示超溫！</small></span>
            </label>
            <label class="check-card ${g.datalogNormal ? 'checked' : ''}">
              <input type="checkbox" data-guide-bool="datalogNormal" ${g.datalogNormal ? 'checked' : ''}>
              <span class="check-card-text"><strong>第二道：DATALOG 數據溫度計符合 2~10℃ 規範</strong><small>全程開啟連續記錄，到院後可匯出溫度曲線存查</small></span>
            </label>
          </div>

          <div class="form-grid mb-12">
            <div class="field">
              <label>DATALOG 實測溫度（℃，規範 2~10℃）</label>
              <input type="number" step="0.1" inputmode="decimal" value="${g.datalogTemp}" data-guide-text="datalogTemp" placeholder="例：4.2">
            </div>
          </div>

          <div class="bt10-guide mb-12">
            <div class="bt10-item">
              <div class="bt10-badge-visual"><span class="bt10-dot-red"></span><span class="bt10-bar yellow"></span><span class="bt10-bar blue"></span></div>
              <div style="font-weight:700;font-size:0.82rem;">① 貼附並按壓紅點啟動</div>
              <div class="muted-text">確認未變色（維持黃＋藍）</div>
            </div>
            <div class="bt10-item">
              <div class="bt10-badge-visual" style="background:#93c5fd;border-color:#2563eb;"><span class="bt10-dot-red"></span><span class="bt10-bar blue"></span><span class="bt10-bar blue"></span></div>
              <div style="font-weight:700;font-size:0.82rem;color:var(--primary);">② 高於額定溫度即不可逆變色</div>
              <div class="muted-text">⚠️ 變色即異常，立即停止輸血！</div>
            </div>
          </div>

          <div class="guide-footer-nav">
            <button type="button" class="btn btn-outline" data-guide-step="2">⬅ 上一步</button>
            <button type="button" class="btn btn-primary btn-lg" data-guide-step="4">下一步：輸血前 5 步安全防呆 ➜</button>
          </div>
        </div>
      </div>

      <!-- ==================== STEP 4 ==================== -->
      <div class="card guide-step-card ${g.currentStep === 4 ? 'active' : ''}">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">Step 4｜血品輸注前 5 步安全防呆（註 4、註 5）</h2>
            <p class="card-subtitle">所有關鍵項目預設不勾選，請於現場逐一確認完成，特別注意「先抽紫頭管再輸血」！</p>
          </div>
          <span class="badge badge-scene">現場組</span>
        </div>
        <div class="card-body">
          <div class="alert alert-danger">
            <div class="alert-title">⚠️ 最容易遺漏關鍵步驟：輸血前務必先抽「紫頭管（含 EDTA）」！</div>
            輸入 O 型血後將影響醫院後續血型檢驗，務必於<strong>開始輸血前</strong>抽取紫頭管 3 ml 備血檢體，並於管上寫明<strong>傷患姓名、身分證字號</strong>！
          </div>

          <div style="display:flex;flex-direction:column;gap:10px;">
            <label class="check-card ${g.preChecks.consentDone ? 'checked' : ''}">
              <input type="checkbox" data-guide-pre="consentDone" ${g.preChecks.consentDone ? 'checked' : ''}>
              <span class="check-card-text">
                <strong>① 取得知情同意（填寫【附表3 輸血同意書】）</strong>
                <small>清醒→本人簽名；意識不清有家屬→家屬簽名；無家屬且昏迷→依醫療法第60條緊急避難由線上醫導授權先搶救，到院補簽。</small>
                <div style="margin-top:6px;"><button type="button" class="btn btn-sm btn-outline" data-jump-tab="form3" data-from-step="4">✍️ 前往填寫【附表3 同意書】</button></div>
              </span>
            </label>

            <label class="check-card ${g.preChecks.ivIoDone ? 'checked' : ''}">
              <input type="checkbox" data-guide-pre="ivIoDone" ${g.preChecks.ivIoDone ? 'checked' : ''}>
              <span class="check-card-text">
                <strong>② 建立大型靜脈管路（18G 以上 IV）或骨針（IO）</strong>
                <small>優先建立 18G(含)以上周邊靜脈留置針；IV 建立困難時依骨內針流程建立 IO。</small>
              </span>
            </label>

            <label class="check-card ${g.preChecks.drugsReady ? 'checked' : ''}">
              <input type="checkbox" data-guide-pre="drugsReady" ${g.preChecks.drugsReady ? 'checked' : ''}>
              <span class="check-card-text">
                <strong>③ 備妥輸血反應急救藥物與現場傷情處置藥物</strong>
                <small>確認攜帶輸血加溫器、加壓袋（&lt;300mmHg）、全新輸液套及急救藥品隨時可用。</small>
              </span>
            </label>

            <label class="check-card ${g.preChecks.dualVerifyDone ? 'checked' : ''}">
              <input type="checkbox" data-guide-pre="dualVerifyDone" ${g.preChecks.dualVerifyDone ? 'checked' : ''}>
              <span class="check-card-text">
                <strong>④ 雙重核血辨識（現場輸血認證 EMT-P ＋ 至少一位 EMT-2 層級以上人員）</strong>
                <small>共同核對：傷患姓名、血品種類（O+ LPR E(-)c(-)）、血型、血袋號碼（${s.form6.barcode1 || '未填'}）、有效期限、包裝完整、無變色、無大型凝血塊、無氣泡，且冷鏈 2~10℃ 合格。</small>
                <div style="margin-top:6px;"><button type="button" class="btn btn-sm btn-outline" data-jump-tab="form4" data-from-step="4">✍️ 前往【附表4】進行雙人簽章</button></div>
              </span>
            </label>

            <label class="check-card ${s.form4.purpleTube3ml && s.form4.purpleTubeLabeled ? 'checked' : ''}">
              <input type="checkbox" id="chk-guide-purple" ${s.form4.purpleTube3ml && s.form4.purpleTubeLabeled ? 'checked' : ''}>
              <span class="check-card-text">
                <strong>⑤ 輸血前已抽取「紫頭管（EDTA）3ml」並完成管身標註</strong>
                <small>管身須標註傷患姓名、身分證字號（同步勾選【附表4】輸血前抽檢欄位）。</small>
              </span>
            </label>
          </div>

          <div class="guide-footer-nav">
            <button type="button" class="btn btn-outline" data-guide-step="3">⬅ 上一步</button>
            <button type="button" class="btn btn-primary btn-lg" data-guide-step="5">下一步：開始輸注與計時監測 ➜</button>
          </div>
        </div>
      </div>

      <!-- ==================== STEP 5 ==================== -->
      <div class="card guide-step-card ${g.currentStep === 5 ? 'active' : ''}">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">Step 5｜輸注計時、生命徵象監測與不良反應處置（註 5）</h2>
            <p class="card-subtitle">最高可承受流速＋輸血加溫器＋體外保暖；留置室溫 ≦ 30 分鐘、領出 4 小時內輸畢</p>
          </div>
          <span class="badge badge-scene">現場組</span>
        </div>
        <div class="card-body">
          <div class="timer-panel">
            <div>
              <div style="font-size:0.78rem;color:#94a3b8;font-weight:600;">第 1 袋輸血計時器（開始時間：${s.form4.bags[0].startTime || '尚未啟動'}）</div>
              <div class="timer-clock" id="transfusion-timer-clock">00:00:00</div>
              <div class="timer-milestones" id="timer-milestones">
                <span class="milestone-tag" data-ms="5">⏱ 5分鐘監測</span>
                <span class="milestone-tag" data-ms="15">⏱ 15分鐘監測</span>
                <span class="milestone-tag" data-ms="30">⚠️ 室溫上限30分</span>
                <span class="milestone-tag" data-ms="240">🩸 4小時內輸畢</span>
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-emerald" id="btn-timer-start">${g.timerRunning ? '⏸ 暫停計時' : '▶ 開始輸血計時'}</button>
              <button type="button" class="btn btn-header" id="btn-timer-reset">重設計時</button>
            </div>
          </div>

          <div class="note-subtle">
            <strong>輸注重點：</strong>可承受最高速度（加壓袋 &lt;300mmHg）＋加溫器＋體外保暖；<strong>室溫 ≦ 30 分鐘</strong>、領出 <strong>4 小時內輸畢</strong>。
          </div>

          <div class="alert alert-danger">
            <div class="alert-title">🚨 不良反應緊急處置三步驟</div>
            <div style="font-size:0.83rem;">
              <strong>警訊：</strong>發熱(≧1℃)、寒顫、蕁麻疹、潮紅、呼吸困難、胸/下背痛、血壓驟降。<br>
              <strong>處置：</strong>① <strong>立即停血</strong>，換全新輸液套以 0.9% NS 維持靜脈 → ② <strong>通報線上醫導</strong> → ③ 依醫囑給藥並填【附表5】。
            </div>
            <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-trigger-reaction">🚨 啟動不良反應 → 開啟【附表5】</button>
              <button type="button" class="btn btn-outline btn-sm" data-jump-tab="form4" data-from-step="5">📝 前往【附表4】記錄生命徵象</button>
            </div>
          </div>

          <div class="guide-footer-nav">
            <button type="button" class="btn btn-outline" data-guide-step="4">⬅ 上一步</button>
            <button type="button" class="btn btn-primary btn-lg" data-guide-step="6">下一步：到院交接與血品核銷繳回 ➜</button>
          </div>
        </div>
      </div>

      <!-- ==================== STEP 6 ==================== -->
      <div class="card guide-step-card ${g.currentStep === 6 ? 'active' : ''}">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title">Step 6｜後送原則、血品核銷與繳回核對（註 5 之十一、註 6）</h2>
            <p class="card-subtitle">系統會自動比對「供血醫院」與「受血醫院」，提供對應的交付與跨院轉供清單</p>
          </div>
          <span class="badge badge-guide">結案歸檔</span>
        </div>
        <div class="card-body">
          <div class="form-grid mb-12">
            <div class="field">
              <label>供血責任醫院</label>
              <input type="text" list="hospital-datalist" value="${s.shared.supplyHospital}" data-shared-field="supplyHospital" placeholder="供血醫院">
            </div>
            <div class="field">
              <label>實際後送（受血）責任醫院（優先送回供血醫院）</label>
              <input type="text" list="hospital-datalist" value="${s.shared.receiveHospital}" data-shared-field="receiveHospital" placeholder="受血醫院">
            </div>
          </div>

          ${
            sameHospital
              ? `<div class="note-subtle">
                   <strong>🏥 同院交付（送回供血醫院）：</strong><br>
                   • <strong>交急診轉血庫：</strong>空血袋、紫頭管（補填病歷號）、附表 3/4/5、附表 6 下聯。<br>
                   • <strong>繳回急診：</strong>器材、未用藥耗材、附表 1/2。
                 </div>`
              : `<div class="alert alert-warning">
                   <div class="alert-title">🔄 跨院後送（啟動血品轉供）</div>
                   <div style="font-size:0.83rem;">
                     1. 回報指揮中心通報「${escHtml(s.shared.supplyHospital)}」血庫辦理轉供。<br>
                     2. <strong>交受血醫院（${escHtml(s.shared.receiveHospital)}）急診：</strong>空血袋、紫頭管（補病歷號）、附表 3/4/5、附表 6 下聯。<br>
                     3. <strong>繳回供血醫院急診：</strong>器材、未用藥耗材、附表 1/2。
                   </div>
                 </div>`
          }

          <div class="check-grid mb-12">
            <label class="check-card ${g.unusedBlood ? 'checked' : ''}">
              <input type="checkbox" data-guide-bool="unusedBlood" ${g.unusedBlood ? 'checked' : ''}>
              <span class="check-card-text"><strong>院前血品未使用（例如提早脫困）</strong><small>勾選查看回收原則</small></span>
            </label>
          </div>

          ${
            g.unusedBlood
              ? `<div class="note-subtle">
                   <strong>血品未使用原則：</strong>已離院前往現場→隨傷患後送受血醫院依轉供入庫；未離院且保冷未斷 &lt;30 分→供血醫院回收（最終以血庫判定為準，並填【附表4】第三節）。
                 </div>`
              : ''
          }

          <div class="note-subtle">
            <strong>存查備註：</strong>【附表6】下聯請拍照或上傳本系統 PDF 至救護科<strong>存查七年</strong>。
          </div>

          <div class="guide-footer-nav">
            <button type="button" class="btn btn-outline" data-guide-step="5">⬅ 上一步</button>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-lg" id="btn-guide-export-all">📄 匯出全套填妥 PDF（附表1～6）</button>
              <button type="button" class="btn btn-emerald btn-lg" id="btn-guide-upload-cloud">☁️ 一鍵上傳 PDF 至雲端備查</button>
            </div>
          </div>
        </div>
      </div>
    `;

    updateTimerDisplay();
  }

  function updateTimerDisplay() {
    const clockEl = document.getElementById('transfusion-timer-clock');
    const msWrap = document.getElementById('timer-milestones');
    if (!clockEl || !msWrap) return;

    const g = AppState.get().guide;
    const elapsed = g.timerStartEpoch ? Date.now() - g.timerStartEpoch : 0;
    clockEl.textContent = formatElapsed(elapsed);
    const mins = elapsed / 60000;

    msWrap.querySelectorAll('[data-ms]').forEach((tag) => {
      const target = Number(tag.dataset.ms);
      tag.classList.remove('reached', 'overdue');
      if (g.timerStartEpoch) {
        if (target === 30 && mins >= 30) tag.classList.add('overdue');
        else if (target === 240 && mins >= 240) tag.classList.add('overdue');
        else if (mins >= target) tag.classList.add('reached');
      }
    });
  }

  function startTicker() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      if (AppState.get().guide.timerRunning) {
        updateTimerDisplay();
      }
    }, 1000);
  }

  // 事件代理
  document.addEventListener('click', (e) => {
    const stepBtn = e.target.closest('[data-guide-step]');
    if (stepBtn) {
      AppState.get().guide.currentStep = Number(stepBtn.dataset.guideStep);
      AppState.save();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (e.target.id === 'btn-copy-mist') {
      const text = buildMistText(AppState.get());
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => window.showToast('已複製 MIST 回報稿，可直接貼至群組或口述回報', 'success'));
      } else {
        window.showToast('請手動選取上方文字複製', 'warning');
      }
      return;
    }

    if (e.target.id === 'btn-timer-start') {
      const s = AppState.get();
      if (!s.guide.timerRunning) {
        if (!s.guide.timerStartEpoch) {
          s.guide.timerStartEpoch = Date.now();
          if (!s.form4.bags[0].startTime) {
            s.form4.bags[0].startTime = AppState.getNowTime();
          }
          if (!s.form5.startTime) {
            s.form5.startTime = s.form4.bags[0].startTime;
          }
        }
        s.guide.timerRunning = true;
        window.showToast('已開始輸血計時，並自動記錄第 1 袋起始時間', 'success');
      } else {
        s.guide.timerRunning = false;
        window.showToast('已暫停計時', 'warning');
      }
      AppState.save();
      return;
    }

    if (e.target.id === 'btn-timer-reset') {
      const s = AppState.get();
      s.guide.timerRunning = false;
      s.guide.timerStartEpoch = null;
      AppState.save();
      window.showToast('已重設輸血計時器', 'warning');
      return;
    }

    if (e.target.id === 'btn-trigger-reaction') {
      const s = AppState.get();
      s.form5.hasReaction = 'yes';
      if (!s.form5.onsetTime) s.form5.onsetTime = AppState.getNowTime();
      if (!s.form5.bagBarcode && s.form6.barcode1) s.form5.bagBarcode = s.form6.barcode1;
      AppState.save();
      window.AppUI.switchTab('form5');
      window.showToast('已開啟【附表5 輸血反應通知單】並填入反應時間，請立即依 SOP 處置！', 'error');
      return;
    }

    if (e.target.id === 'btn-guide-export-all') {
      window.PDFGenerator.exportAllForms();
      return;
    }
    if (e.target.id === 'btn-guide-upload-cloud') {
      window.CloudSync.uploadFullPdfToCloud();
      return;
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    const s = AppState.get();

    if (t.dataset.guideBool) {
      s.guide[t.dataset.guideBool] = t.checked;
      if (t.dataset.guideBool === 'mdApproved') {
        s.form4.indications.mdOrder = t.checked;
        s.form6.authorizedCheck = t.checked;
      }
      AppState.save();
      return;
    }

    if (t.dataset.guideAbc) {
      const key = t.dataset.guideAbc;
      s.guide[key] = t.checked;
      // 同步附表4啟動指標
      s.form4.indications.penetrating = s.guide.abcPenetrating;
      s.form4.indications.sbp90 = s.guide.abcSbp90;
      s.form4.indications.hr120 = s.guide.abcHr120;
      s.form4.indications.fastPos = s.guide.abcEfast;
      s.form4.indications.abcGe2 = calcAbcScore(s.guide) >= 2;
      AppState.save();
      return;
    }

    if (t.name === 'hasCertEmtp') {
      s.guide.hasCertEmtpOnScene = t.value;
      AppState.save();
      return;
    }

    if (t.dataset.guidePre) {
      s.guide.preChecks[t.dataset.guidePre] = t.checked;
      if (t.dataset.guidePre === 'consentDone') {
        s.form4.vitals.pre.checks.consent = t.checked;
      }
      AppState.save();
      return;
    }

    if (t.id === 'chk-guide-purple') {
      s.form4.purpleTube3ml = t.checked;
      s.form4.purpleTubeLabeled = t.checked;
      s.guide.preChecks.purpleTubeDone = t.checked;
      AppState.save();
      return;
    }

    if (t.dataset.guidePreVital || t.dataset.guideText) {
      AppState.save();
      render();
    }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    const s = AppState.get();

    if (t.dataset.guidePreVital) {
      const f = t.dataset.guidePreVital;
      s.form4.vitals.pre[f] = t.value;
      // 自動連動判定 SBP<=90, HR>=120, SI>=1.0
      const sbp = parseFloat(s.form4.vitals.pre.sbp);
      const hr = parseFloat(s.form4.vitals.pre.hr);
      if (!isNaN(sbp) && sbp > 0) {
        s.guide.abcSbp90 = sbp <= 90;
        s.form4.indications.sbp90 = sbp <= 90;
      }
      if (!isNaN(hr) && hr > 0) {
        s.guide.abcHr120 = hr >= 120;
        s.form4.indications.hr120 = hr >= 120;
      }
      if (!isNaN(sbp) && sbp > 0 && !isNaN(hr) && hr > 0) {
        s.form4.indications.siGe1 = hr / sbp >= 1.0;
      }
      s.form4.indications.abcGe2 = calcAbcScore(s.guide) >= 2;
      AppState.save();
      return;
    }

    if (t.dataset.guideText) {
      s.guide[t.dataset.guideText] = t.value;
      const v = parseFloat(t.value);
      if (t.dataset.guideText === 'datalogTemp' && !isNaN(v)) {
        const ok = v >= 2 && v <= 10;
        s.guide.datalogNormal = ok;
        s.form4.bags[0].tempOk = ok && s.guide.bt10Normal;
      }
      AppState.save();
    }
  });

  startTicker();
  window.WorkflowGuide = { render };
})();
