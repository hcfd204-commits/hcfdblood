/* ==========================================================================
   新竹市消防局 到院前輸血 附表 1 ～ 附表 6 互動表單模組
   完全對應 P.6～P.11 欄位，並套用確認規範：溫控 2~10℃、雙重核對 EMT-P + EMT-2以上
   ========================================================================== */

(function () {
  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderDateTime24(bindPath, rawVal) {
    const dt = window.Time24
      ? window.Time24.splitDateTime(rawVal)
      : { date: (rawVal || '').split('T')[0] || '', time: ((rawVal || '').split('T')[1] || '').slice(0, 5) };
    return `
      <div class="dt24-group">
        <input type="date" class="dt24-date" value="${esc(dt.date)}" data-dt-date="${bindPath}">
        <input type="text" inputmode="numeric" maxlength="5" class="time24-input dt24-time" placeholder="HH:mm" value="${esc(dt.time)}" data-dt-time="${bindPath}">
        <button type="button" class="btn btn-sm btn-outline" data-fill-now-dt="${bindPath}">現在</button>
      </div>
    `;
  }

  function renderTime24Input(attrStr, val, nowBtnAttr) {
    return `
      <div class="input-with-btn">
        <input type="text" inputmode="numeric" maxlength="5" class="time24-input" placeholder="HH:mm" value="${esc(val)}" ${attrStr}>
        ${nowBtnAttr ? `<button type="button" class="btn btn-sm btn-outline" ${nowBtnAttr}>現在</button>` : ''}
      </div>
    `;
  }

  function returnToGuideBar(defaultStep) {
    const cur = AppState.get().guide.currentStep || defaultStep || 1;
    return `
      <div class="form-return-bar no-print">
        <span class="muted-text">填寫與簽署會自動暫存</span>
        <button type="button" class="btn btn-emerald" data-return-guide="${cur}">
          ✅ 填寫完成，返回步驟指引（Step ${cur}）
        </button>
      </div>
    `;
  }

  function sharedMetaBanner(fields) {
    const sh = AppState.get().shared;
    const map = {
      caseNo: ['救護紀錄表案號', sh.caseNo || '（上方共用欄填寫）'],
      date: ['出勤/申請日期', sh.date || '—'],
      dispatchUnit: ['出勤分隊', sh.dispatchUnit || '—'],
      pickupUnit: ['領血單位/分隊', sh.pickupUnit || sh.dispatchUnit || '—'],
      supplyHospital: ['供血責任醫院', sh.supplyHospital || '—'],
      receiveHospital: ['受血責任醫院', sh.receiveHospital || '—'],
      medicalDirector: ['線上醫療指導醫師', sh.medicalDirector || '—'],
      patientName: ['傷患姓名', sh.patientName || '—'],
      genderAge: ['性別 / 年齡', `${sh.patientGender || '—'} / ${sh.patientAge ? sh.patientAge + '歲' : '—'}`],
      patientId: ['身分證字號', sh.patientId || '—'],
      patientBirthday: ['生日', sh.patientBirthday || '—']
    };
    const items = fields
      .map((k) => {
        const [label, v] = map[k];
        return `<div style="background:var(--slate-50);border:1px solid var(--slate-200);border-radius:8px;padding:6px 10px;min-width:0;">
          <div style="font-size:0.72rem;color:var(--slate-500);font-weight:600;">${label}</div>
          <div style="font-size:0.88rem;font-weight:700;color:var(--slate-900);word-break:break-word;">${esc(v)}</div>
        </div>`;
      })
      .join('');
    return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:8px;margin-bottom:14px;">${items}</div>`;
  }

  /* -------------------- 附表 1：器材領用/繳回表（P.6） -------------------- */
  function renderForm1() {
    const el = document.getElementById('panel-form1');
    if (!el) return;
    const s = AppState.get();
    const f = s.form1;

    const rows = HSINCHU_CONFIG.equipmentItems
      .map(
        (it) => `
        <tr>
          <td style="text-align:center;font-weight:700;">${it.no}</td>
          <td>${esc(it.name)}</td>
          <td style="width:110px;">
            <div style="display:flex;align-items:center;gap:4px;">
              <input type="number" min="0" inputmode="numeric" value="${esc(f.borrowed[it.id])}" data-f1-borrow="${it.id}">
              <span>${it.unit}</span>
            </div>
          </td>
          <td style="width:110px;">
            <div style="display:flex;align-items:center;gap:4px;">
              <input type="number" min="0" inputmode="numeric" value="${esc(f.returned[it.id])}" data-f1-return="${it.id}" placeholder="0">
              <span>${it.unit}</span>
            </div>
          </td>
        </tr>`
      )
      .join('');

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title"><span class="badge badge-pickup">附表 1｜領血組</span> 新竹市消防局到院前輸血器材領用/繳回表</h2>
            <p class="card-subtitle">本表一式二份：出勤時攜帶領用，到院點交後一份由急診留存、一份由緊急救護科存查</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-outline" id="btn-f1-fill-return">一鍵填入全數繳回</button>
            <button type="button" class="btn btn-sm btn-primary" data-export-single="form1">📄 匯出本表 PDF</button>
          </div>
        </div>
        <div class="card-body">
          ${sharedMetaBanner(['caseNo', 'pickupUnit', 'supplyHospital', 'receiveHospital'])}

          <div class="section-heading">一、器材與耗材點交清單</div>
          <div class="table-wrap mb-12">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:54px;text-align:center;">項次</th>
                  <th>醫材名稱</th>
                  <th style="width:120px;">領用數量</th>
                  <th style="width:120px;">繳回數量</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>

          <div class="section-heading">二、領用與繳回簽核認證</div>
          <div class="form-grid-2 mb-12">
            <div class="field">
              <label>出勤領用時間（24小時制）</label>
              ${renderDateTime24('form1.borrowTime', f.borrowTime)}
            </div>
            <div class="field">
              <label>到院繳回時間（24小時制）</label>
              ${renderDateTime24('form1.returnTime', f.returnTime)}
            </div>
          </div>

          <div class="sig-grid sig-grid-2x2">
            ${SignaturePadUI.renderSlotHtml({ key: 'f1_borrowEmt', label: '領用人（領血 EMT 簽章）' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f1_supplyIssuer', label: '供血醫院發放人簽章' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f1_returnEmt', label: '繳回人（EMT 簽章）' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f1_receiveChecker', label: '受血／供血醫院驗收人簽章' })}
          </div>
          ${returnToGuideBar(2)}
        </div>
      </div>
    `;
  }

  /* -------------------- 附表 2：雙軌派遣藥物領用/繳回表（P.7） -------------------- */
  function renderForm2() {
    const el = document.getElementById('panel-form2');
    if (!el) return;
    const s = AppState.get();
    const f = s.form2;

    const rows = HSINCHU_CONFIG.drugItems
      .map(
        (it) => `
        <tr>
          <td style="text-align:center;font-weight:700;">${it.no}</td>
          <td style="font-weight:600;">${esc(it.ingredient)}</td>
          <td>${esc(it.name)}</td>
          <td style="width:92px;">
            <input type="number" min="0" inputmode="numeric" value="${esc(f.borrowed[it.id])}" data-f2-borrow="${it.id}">
          </td>
          <td style="width:92px;">
            <input type="number" min="0" inputmode="numeric" value="${esc(f.returned[it.id])}" data-f2-return="${it.id}" placeholder="0">
          </td>
        </tr>`
      )
      .join('');

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title"><span class="badge badge-pickup">附表 2｜領血組</span> 新竹市消防局雙軌派遣藥物領用/繳回表</h2>
            <p class="card-subtitle">本表一式二份：出勤時攜帶領用，到院點交後一份由急診留存、一份由緊急救護科存查</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-outline" id="btn-f2-fill-return">一鍵填入未用全數繳回</button>
            <button type="button" class="btn btn-sm btn-primary" data-export-single="form2">📄 匯出本表 PDF</button>
          </div>
        </div>
        <div class="card-body">
          ${sharedMetaBanner(['caseNo', 'pickupUnit', 'supplyHospital', 'receiveHospital'])}

          <div class="section-heading">一、藥品點交清單</div>
          <div class="table-wrap mb-12">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:52px;text-align:center;">項次</th>
                  <th>藥品主成分</th>
                  <th>藥品名</th>
                  <th style="width:96px;">領用數量</th>
                  <th style="width:96px;">繳回數量</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>

          <div class="section-heading">二、領用與繳回簽核認證</div>
          <div class="form-grid-2 mb-12">
            <div class="field">
              <label>出勤領用時間（24小時制）</label>
              ${renderDateTime24('form2.borrowTime', f.borrowTime)}
            </div>
            <div class="field">
              <label>到院繳回時間（24小時制）</label>
              ${renderDateTime24('form2.returnTime', f.returnTime)}
            </div>
          </div>

          <div class="sig-grid sig-grid-2x2">
            ${SignaturePadUI.renderSlotHtml({ key: 'f2_borrowEmt', label: '領用人（出勤領血 EMT 簽章）' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f2_supplyIssuer', label: '供血醫院發放人簽章' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f2_returnEmt', label: '繳回人（EMT 簽章）' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f2_receiveChecker', label: '受血／供血醫院驗收人簽章' })}
          </div>
          ${returnToGuideBar(2)}
        </div>
      </div>
    `;
  }

  /* -------------------- 附表 3：到院前輸血同意書（P.8） -------------------- */
  function renderForm3() {
    const el = document.getElementById('panel-form3');
    if (!el) return;
    const s = AppState.get();
    const f = s.form3;

    const riskRows = HSINCHU_CONFIG.consentRiskTable
      .map(
        (r) => `
        <tr>
          <td style="font-weight:700;white-space:nowrap;">${esc(r.type)}</td>
          <td>${esc(r.symptoms)}</td>
          <td style="white-space:nowrap;">${esc(r.rate)}</td>
        </tr>`
      )
      .join('');

    const isPatient = f.consentType === 'patient';
    const isFamily = f.consentType === 'family';
    const isEmergency = f.consentType === 'emergency';

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title"><span class="badge badge-scene">附表 3｜現場組</span> 新竹市消防局到院前輸血同意書</h2>
            <p class="card-subtitle">由執行救護員向傷患或家屬說明後簽署；意識不清且現場無家屬依緊急避難搶救，到院後補簽</p>
          </div>
          <button type="button" class="btn btn-sm btn-primary" data-export-single="form3">📄 匯出本表 PDF</button>
        </div>
        <div class="card-body">
          ${sharedMetaBanner(['caseNo', 'patientName', 'genderAge', 'patientId', 'patientBirthday'])}

          <div class="note-subtle">
            <strong>一、處置目的與效益（嚴重創傷大量出血／出血性休克）：</strong>
            即時輸注「<strong>${HSINCHU_CONFIG.bloodSpecFull}</strong>」補充血容量與組織氧合；生理食鹽水無法取代攜氧功能。
          </div>

          <div class="section-heading">二、輸血可能發生之不良反應與發生機率（向傷患/家屬口頭說明用）</div>
          <div class="table-wrap mb-12">
            <table class="data-table">
              <thead>
                <tr>
                  <th>不良反應種類</th>
                  <th>常見臨床症狀表現</th>
                  <th>發生可能機率（文獻）</th>
                </tr>
              </thead>
              <tbody>${riskRows}</tbody>
            </table>
          </div>

          <div class="section-heading">三、知情同意確認與簽章宣告</div>
          <div class="note-subtle">
            <strong>【救護技術員/醫師說明宣告】</strong>已充分向傷患或家屬說明輸血之目的、效益、可能風險及不良反應處置措施。
          </div>

          <div class="form-grid-2 mb-12">
            <div class="field">
              <label>說明救護技術員（EMT-P，同步共用欄）</label>
              <input type="text" value="${esc(s.shared.sceneEmtp)}" data-shared-field="sceneEmtp" placeholder="EMT-P 姓名">
            </div>
            <div class="field">
              <label>說明時間（24小時制）</label>
              ${renderDateTime24('form3.explainTime', f.explainTime)}
            </div>
          </div>

          <div class="sig-grid mb-12">
            ${SignaturePadUI.renderSlotHtml({ key: 'f3_emtp', label: '說明救護技術員（EMT-P 簽名）' })}
            ${SignaturePadUI.renderSlotHtml({
              key: 'f3_md',
              label: '線上醫療指導醫師授權簽名（可產生遠端連結）',
              allowRemote: true,
              remoteRole: 'md_consent'
            })}
          </div>

          <div class="section-heading">立同意書人意願與簽署方式（請擇一勾選）</div>
          <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px;">
            <label class="check-card ${isPatient ? 'checked' : ''}">
              <input type="radio" name="f3_consentType" value="patient" ${isPatient ? 'checked' : ''}>
              <span class="check-card-text">
                <strong>【傷患本人簽名同意】</strong>
                <small>本人已獲充分說明，瞭解輸血治療之必要性、效益與風險，並同意接受到院前緊急輸血。</small>
              </span>
            </label>
            <label class="check-card ${isFamily ? 'checked' : ''}">
              <input type="radio" name="f3_consentType" value="family" ${isFamily ? 'checked' : ''}>
              <span class="check-card-text">
                <strong>【家屬／法定代理人代簽】</strong>
                <small>傷患因傷勢嚴重或手部受傷無法親簽，經說明後由在場家屬代為同意接受輸血。</small>
              </span>
            </label>
            <label class="check-card ${isEmergency ? 'checked-danger' : ''}">
              <input type="radio" name="f3_consentType" value="emergency" ${isEmergency ? 'checked' : ''}>
              <span class="check-card-text">
                <strong>【緊急危難逕行處置宣告（無家屬／意識不清）】</strong>
                <small>傷患意識不清且無家屬在場，生命瀕危確有緊急輸血適應症，依醫療法第 60 條緊急救治規定先予實施輸血搶救，後續交由急診向家屬說明補簽。</small>
              </span>
            </label>
          </div>

          <!-- 本人親簽 -->
          <div class="card ${isPatient ? '' : 'dimmed'}" style="margin-bottom:12px;">
            <div class="card-body">
              <div style="font-weight:700;margin-bottom:8px;">① 傷患本人簽名欄</div>
              <div class="form-grid-2 mb-12">
                <div class="field">
                  <label>立同意書人（傷患姓名）</label>
                  <input type="text" value="${esc(s.shared.patientName)}" readonly>
                </div>
                <div class="field">
                  <label>聯絡電話</label>
                  <input type="tel" value="${esc(f.patientPhone)}" data-bind="form3.patientPhone" placeholder="09xx-xxxxxx">
                </div>
              </div>
              ${SignaturePadUI.renderSlotHtml({ key: 'f3_patient', label: '立同意書人（傷患本人簽名）' })}
            </div>
          </div>

          <!-- 家屬代簽 -->
          <div class="card ${isFamily ? '' : 'dimmed'}" style="margin-bottom:12px;">
            <div class="card-body">
              <div style="font-weight:700;margin-bottom:8px;">② 家屬／法定代理人代簽欄</div>
              <div class="form-grid-3 mb-12">
                <div class="field">
                  <label>家屬姓名</label>
                  <input type="text" value="${esc(f.familyName)}" data-bind="form3.familyName" placeholder="代簽人姓名">
                </div>
                <div class="field">
                  <label>與傷患之關係</label>
                  <input type="text" value="${esc(f.familyRelation)}" data-bind="form3.familyRelation" placeholder="例：配偶、父子">
                </div>
                <div class="field">
                  <label>聯絡電話</label>
                  <input type="tel" value="${esc(f.familyPhone)}" data-bind="form3.familyPhone" placeholder="09xx-xxxxxx">
                </div>
              </div>
              ${SignaturePadUI.renderSlotHtml({ key: 'f3_family', label: '立同意書人（家屬簽名）' })}
            </div>
          </div>

          <!-- 到院補簽 -->
          <div class="card ${isEmergency ? '' : 'dimmed'}" style="margin-bottom:0;">
            <div class="card-body">
              <div style="font-weight:700;margin-bottom:8px;">③ 到院補簽欄（緊急危難逕行處置後於急診補簽）</div>
              <div class="form-grid-3 mb-12">
                <div class="field">
                  <label>急診補簽人姓名</label>
                  <input type="text" value="${esc(f.erMakeupName)}" data-bind="form3.erMakeupName" placeholder="到院後由家屬或傷患補簽">
                </div>
                <div class="field">
                  <label>與傷患之關係</label>
                  <input type="text" value="${esc(f.erMakeupRelation)}" data-bind="form3.erMakeupRelation" placeholder="例：配偶、本人">
                </div>
                <div class="field">
                  <label>補簽時間（24小時制）</label>
                  ${renderDateTime24('form3.erMakeupTime', f.erMakeupTime)}
                </div>
              </div>
              ${SignaturePadUI.renderSlotHtml({ key: 'f3_erMakeup', label: '到院補簽（急診家屬／傷患簽名）' })}
            </div>
          </div>
          ${returnToGuideBar(4)}
        </div>
      </div>
    `;
  }

  /* -------------------- 附表 4：傷患治療紀錄表（P.9） -------------------- */
  function renderForm4() {
    const el = document.getElementById('panel-form4');
    if (!el) return;
    const s = AppState.get();
    const f = s.form4;

    const mechHtml = HSINCHU_CONFIG.traumaMechanisms
      .map(
        (m) => `
        <label class="inline-check">
          <input type="checkbox" data-f4-mech="${m.id}" ${f.mechanisms[m.id] ? 'checked' : ''}>
          <span>${m.label}</span>
        </label>`
      )
      .join('');

    const indItems = [
      ['abcGe2', 'ABC評分≧2'],
      ['sbp90', 'SBP≦90'],
      ['hr120', 'HR≧120'],
      ['penetrating', '穿透傷'],
      ['fastPos', 'FAST(+)'],
      ['crushTrap', '壓砸夾困'],
      ['siGe1', 'SI≧1.0'],
      ['mdOrder', '醫導醫囑']
    ]
      .map(
        ([k, lbl]) => `
        <label class="inline-check">
          <input type="checkbox" data-f4-ind="${k}" ${f.indications[k] ? 'checked' : ''}>
          <span>${lbl}</span>
        </label>`
      )
      .join('');

    const bagsHtml = f.bags
      .map(
        (bag, idx) => `
        <div class="vital-stage-card" style="margin-bottom:10px;">
          <div class="vital-stage-head">
            <span class="vital-stage-title">🩸 第 ${idx + 1} 袋｜${HSINCHU_CONFIG.bloodSpecShort}</span>
            <label class="inline-check" style="font-weight:700;color:${bag.tempOk ? 'var(--emerald)' : 'var(--primary)'};">
              <input type="checkbox" data-f4-bag-temp="${idx}" ${bag.tempOk ? 'checked' : ''}>
              <span>溫標合格（2~10℃）</span>
            </label>
          </div>
          <div class="form-grid">
            <div class="field">
              <label>血袋號碼（與附表6連動）</label>
              <input type="text" value="${esc(bag.barcode)}" data-sync-barcode="${idx + 1}" placeholder="輸入或掃描血袋號碼">
            </div>
            <div class="field">
              <label>起始時間（24H）</label>
              ${renderTime24Input(`data-f4-bag="${idx}.startTime"`, bag.startTime, `data-fill-now-bag="${idx}.startTime"`)}
            </div>
            <div class="field">
              <label>結束時間（24H）</label>
              ${renderTime24Input(`data-f4-bag="${idx}.endTime"`, bag.endTime, `data-fill-now-bag="${idx}.endTime"`)}
            </div>
            <div class="field">
              <label>輸注量 (ml)</label>
              <input type="number" min="0" inputmode="numeric" value="${esc(bag.volumeMl)}" data-f4-bag="${idx}.volumeMl" placeholder="例：250">
            </div>
          </div>
        </div>`
      )
      .join('');

    const vitalsCardsHtml = HSINCHU_CONFIG.treatmentStages
      .map((st) => {
        const v = f.vitals[st.id];
        const sbp = parseFloat(v.sbp);
        const hr = parseFloat(v.hr);
        const siText = sbp > 0 && hr > 0 ? `SI: ${(hr / sbp).toFixed(2)}` : '';

        const checksHtml = st.checks
          .map((c) => {
            if (c.hasNum) {
              const numField = c.key === 'bagFinished' ? 'bagFinishedNum' : 'bagChangedNum';
              return `
                <label class="inline-check">
                  <input type="checkbox" data-f4-vcheck="${st.id}.${c.key}" ${v.checks[c.key] ? 'checked' : ''}>
                  <span>${c.prefix}</span>
                  <input type="number" min="1" max="4" style="width:46px;min-height:28px;padding:2px 4px;border:1px solid var(--slate-300);border-radius:4px;" value="${esc(v[numField])}" data-f4-vfield="${st.id}.${numField}">
                  <span>${c.suffix}</span>
                </label>`;
            }
            return `
              <label class="inline-check">
                <input type="checkbox" data-f4-vcheck="${st.id}.${c.key}" ${v.checks[c.key] ? 'checked' : ''}>
                <span>${c.label}</span>
              </label>`;
          })
          .join('');

        return `
          <div class="vital-stage-card">
            <div class="vital-stage-head">
              <span class="vital-stage-title">${st.label} ${siText ? `<span class="badge badge-scene">${siText}</span>` : ''}</span>
              <div style="display:flex;align-items:center;gap:6px;">
                <input type="text" inputmode="numeric" maxlength="5" class="time24-input" placeholder="HH:mm" style="width:86px;min-height:34px;padding:4px 8px;border:1px solid var(--slate-300);border-radius:6px;text-align:center;" value="${esc(v.time)}" data-f4-vfield="${st.id}.time">
                <button type="button" class="btn btn-sm btn-outline" data-fill-now-v4="${st.id}">現在</button>
              </div>
            </div>
            <div class="vital-inputs-grid">
              <div class="field">
                <label>收縮壓 SBP</label>
                <input type="number" inputmode="numeric" value="${esc(v.sbp)}" data-f4-vfield="${st.id}.sbp" placeholder="mmHg">
              </div>
              <div class="field">
                <label>舒張壓 DBP</label>
                <input type="number" inputmode="numeric" value="${esc(v.dbp)}" data-f4-vfield="${st.id}.dbp" placeholder="mmHg">
              </div>
              <div class="field">
                <label>心率 HR</label>
                <input type="number" inputmode="numeric" value="${esc(v.hr)}" data-f4-vfield="${st.id}.hr" placeholder="次/分">
              </div>
              <div class="field">
                <label>呼吸 RR</label>
                <input type="number" inputmode="numeric" value="${esc(v.rr)}" data-f4-vfield="${st.id}.rr" placeholder="次/分">
              </div>
              <div class="field">
                <label>SpO₂ (%)</label>
                <input type="number" inputmode="numeric" value="${esc(v.spo2)}" data-f4-vfield="${st.id}.spo2" placeholder="%">
              </div>
              <div class="field">
                <label>體溫 (℃)</label>
                <input type="number" step="0.1" inputmode="decimal" value="${esc(v.temp)}" data-f4-vfield="${st.id}.temp" placeholder="℃">
              </div>
            </div>
            <div class="vital-actions-row">
              <span class="muted-text" style="font-weight:700;">處置清單：</span>
              ${checksHtml}
            </div>
          </div>`;
      })
      .join('');

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title"><span class="badge badge-scene">附表 4｜現場組</span> 新竹市消防局到院前緊急輸血傷患治療紀錄表</h2>
            <p class="card-subtitle">記錄雙重核血、紫頭管備血、第 1～2 袋輸注時序、5 階段生命徵象及急診床邊交接</p>
          </div>
          <button type="button" class="btn btn-sm btn-primary" data-export-single="form4">📄 匯出本表 PDF</button>
        </div>
        <div class="card-body">
          ${sharedMetaBanner(['caseNo', 'dispatchUnit', 'date', 'patientName', 'genderAge', 'patientId'])}

          <div class="card" style="background:var(--slate-50);margin-bottom:14px;">
            <div class="card-body" style="padding:12px;">
              <div style="font-weight:700;font-size:0.85rem;margin-bottom:6px;">外傷機轉：</div>
              <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:10px;">
                ${mechHtml}
                <input type="text" style="min-height:34px;padding:4px 8px;border:1px solid var(--slate-300);border-radius:6px;flex:1 1 160px;max-width:100%;" placeholder="其他機轉說明" value="${esc(f.mechanismOther)}" data-bind="form4.mechanismOther">
              </div>
              <div style="font-weight:700;font-size:0.85rem;margin-bottom:6px;">啟動指標：</div>
              <div style="display:flex;flex-wrap:wrap;gap:10px;">${indItems}</div>
            </div>
          </div>

          <div class="section-heading">一、血品核對與輸注時序記錄（雙人核對 ＋ 輸血前抽取紫頭管 3ml 檢體）</div>
          <div class="note-subtle">
            <strong>雙重核對：</strong><strong>輸血認證 EMT-P</strong> ＋ 至少 1 名 <strong>EMT-2(含)以上人員</strong>共同核對姓名、血品、血型、血袋號碼、效期、外觀及冷鏈 <strong>2~10℃</strong>。
          </div>

          <div class="form-grid-2 mb-12">
            <div class="field">
              <label>第一核對人（輸血認證 EMT-P）姓名</label>
              <input type="text" value="${esc(f.verifier1Name || s.shared.sceneEmtp)}" data-bind="form4.verifier1Name" placeholder="EMT-P 姓名">
            </div>
            <div class="field">
              <label>第二核對人（EMT-2 層級以上人員）姓名</label>
              <input type="text" value="${esc(f.verifier2Name || s.shared.pickupEmt)}" data-bind="form4.verifier2Name" placeholder="EMT-2 以上人員姓名">
            </div>
          </div>

          <div class="sig-grid mb-12">
            ${SignaturePadUI.renderSlotHtml({ key: 'f4_verifier1', label: '第一核對人簽章（輸血認證 EMT-P）' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f4_verifier2', label: '第二核對人簽章（EMT-2 層級以上人員）' })}
          </div>

          <div class="check-grid mb-12">
            <label class="check-card ${f.purpleTube3ml ? 'checked' : ''}">
              <input type="checkbox" data-bind-bool="form4.purpleTube3ml" ${f.purpleTube3ml ? 'checked' : ''}>
              <span class="check-card-text"><strong>輸血前抽檢：已抽取紫頭管（含 EDTA）3 ml</strong><small>務必於血品輸注前完成抽血</small></span>
            </label>
            <label class="check-card ${f.purpleTubeLabeled ? 'checked' : ''}">
              <input type="checkbox" data-bind-bool="form4.purpleTubeLabeled" ${f.purpleTubeLabeled ? 'checked' : ''}>
              <span class="check-card-text"><strong>已完成紫頭管管身資料填寫</strong><small>註記患者姓名與身分證字號（到院改填病歷號）</small></span>
            </label>
          </div>

          ${bagsHtml}

          <div class="section-heading">二、生命徵象監測與輸血處置記錄</div>
          <div class="vitals-stage-list mb-12">${vitalsCardsHtml}</div>

          <div class="section-heading">三、受血醫院急診床邊交接與血品歸墊簽認</div>
          <div class="form-grid mb-12">
            <div class="field">
              <label>抵達受血醫院時間（24H）</label>
              ${renderTime24Input('data-bind="form4.arriveErTime"', f.arriveErTime, 'data-fill-now="form4.arriveErTime"')}
            </div>
            <div class="field">
              <label>總輸注量：紅血球 (ml)</label>
              <input type="number" min="0" inputmode="numeric" value="${esc(f.totalVolumeMl)}" data-bind="form4.totalVolumeMl" placeholder="例：350">
            </div>
            <div class="field">
              <label>總輸注單位數（單位）</label>
              <input type="number" min="0" step="0.5" inputmode="decimal" value="${esc(f.totalUnits)}" data-bind="form4.totalUnits" placeholder="例：2">
            </div>
            <div class="field">
              <label>空血袋繳回（個）</label>
              <input type="number" min="0" inputmode="numeric" value="${esc(f.emptyBagsReturned)}" data-bind="form4.emptyBagsReturned" placeholder="例：2">
            </div>
          </div>

          <div class="check-grid mb-12">
            <label class="check-card ${f.purpleTubeReturned ? 'checked' : ''}">
              <input type="checkbox" data-bind-bool="form4.purpleTubeReturned" ${f.purpleTubeReturned ? 'checked' : ''}>
              <span class="check-card-text"><strong>備血檢體繳回：紫頭管 3ml 已移交受血醫院</strong></span>
            </label>
          </div>

          <div class="card" style="background:var(--slate-50);margin-bottom:14px;">
            <div class="card-body" style="padding:12px;">
              <div style="font-weight:700;font-size:0.86rem;margin-bottom:8px;">未輸用血品處置（跨院共同血庫機制，視情況勾選）：</div>
              <div style="display:flex;flex-direction:column;gap:8px;">
                <label class="inline-check">
                  <input type="checkbox" data-bind-bool="form4.unusedReturnChecked" ${f.unusedReturnChecked ? 'checked' : ''}>
                  <span>溫控合格送交受血醫院驗收歸墊：</span>
                  <input type="number" min="0" max="4" style="width:60px;min-height:30px;padding:2px 6px;border:1px solid var(--slate-300);border-radius:6px;" value="${esc(f.unusedReturnUnits)}" data-bind="form4.unusedReturnUnits">
                  <span>單位</span>
                </label>
                <label class="inline-check">
                  <input type="checkbox" data-bind-bool="form4.unusedWasteChecked" ${f.unusedWasteChecked ? 'checked' : ''}>
                  <span>院前非醫院端疏失報廢，消防局憑單據核銷：</span>
                  <input type="number" min="0" max="4" style="width:60px;min-height:30px;padding:2px 6px;border:1px solid var(--slate-300);border-radius:6px;" value="${esc(f.unusedWasteUnits)}" data-bind="form4.unusedWasteUnits">
                  <span>單位</span>
                </label>
              </div>
            </div>
          </div>

          <div class="sig-grid sig-grid-2x2">
            ${SignaturePadUI.renderSlotHtml({ key: 'f4_emtp', label: '出勤救護技術員簽章（EMT-P）' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f4_erStaff', label: '受血醫院急診交接醫護簽章' })}
          </div>
          ${returnToGuideBar(5)}
        </div>
      </div>
    `;
  }

  /* -------------------- 附表 5：到院前輸血反應通知單（P.10） -------------------- */
  function renderForm5() {
    const el = document.getElementById('panel-form5');
    if (!el) return;
    const s = AppState.get();
    const f = s.form5;
    const isYes = f.hasReaction === 'yes';

    const rxVitalsHtml = HSINCHU_CONFIG.reactionVitalStages
      .map((st) => {
        const v = f.vitals[st.id];
        return `
          <div class="vital-stage-card">
            <div class="vital-stage-head">
              <span class="vital-stage-title">${st.label}</span>
              <div style="display:flex;align-items:center;gap:6px;">
                <input type="text" inputmode="numeric" maxlength="5" class="time24-input" placeholder="HH:mm" style="width:86px;min-height:34px;padding:4px 8px;border:1px solid var(--slate-300);border-radius:6px;text-align:center;" value="${esc(v.time)}" data-f5-vfield="${st.id}.time">
                <button type="button" class="btn btn-sm btn-outline" data-fill-now-v5="${st.id}">現在</button>
              </div>
            </div>
            <div class="vital-inputs-grid">
              <div class="field"><label>SBP</label><input type="number" inputmode="numeric" value="${esc(v.sbp)}" data-f5-vfield="${st.id}.sbp" placeholder="mmHg"></div>
              <div class="field"><label>DBP</label><input type="number" inputmode="numeric" value="${esc(v.dbp)}" data-f5-vfield="${st.id}.dbp" placeholder="mmHg"></div>
              <div class="field"><label>心率 (次/分)</label><input type="number" inputmode="numeric" value="${esc(v.hr)}" data-f5-vfield="${st.id}.hr"></div>
              <div class="field"><label>呼吸 (次/分)</label><input type="number" inputmode="numeric" value="${esc(v.rr)}" data-f5-vfield="${st.id}.rr"></div>
              <div class="field"><label>SpO₂ (%)</label><input type="number" inputmode="numeric" value="${esc(v.spo2)}" data-f5-vfield="${st.id}.spo2"></div>
              <div class="field"><label>體溫 (℃)</label><input type="number" step="0.1" inputmode="decimal" value="${esc(v.temp)}" data-f5-vfield="${st.id}.temp"></div>
            </div>
          </div>`;
      })
      .join('');

    const symptomGroupsHtml = HSINCHU_CONFIG.reactionSymptomGroups
      .map(
        (grp) => `
        <div style="margin-bottom:10px;">
          <div style="font-weight:700;font-size:0.85rem;color:var(--slate-800);margin-bottom:6px;">【${grp.group}】</div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            ${grp.items
              .map(
                (it) => `
                <label class="inline-check">
                  <input type="checkbox" data-f5-sym="${it.id}" ${f.symptoms[it.id] ? 'checked' : ''}>
                  <span>${it.label}</span>
                </label>`
              )
              .join('')}
          </div>
        </div>`
      )
      .join('');

    const drugRowsHtml = HSINCHU_CONFIG.reactionDrugs
      .map((dr) => {
        const d = f.drugs[dr.id] || { checked: false, time: '' };
        return `
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid var(--slate-200);border-radius:8px;background:#fff;margin-bottom:6px;">
            <label class="inline-check" style="flex:1 1 200px;min-width:0;">
              <input type="checkbox" data-f5-drug-chk="${dr.id}" ${d.checked ? 'checked' : ''}>
              <span>${dr.label}</span>
            </label>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="muted-text">給藥時間(24H)：</span>
              <input type="text" inputmode="numeric" maxlength="5" class="time24-input" placeholder="HH:mm" style="width:84px;min-height:34px;padding:4px 8px;border:1px solid var(--slate-300);border-radius:6px;text-align:center;" value="${esc(d.time)}" data-f5-drug-time="${dr.id}">
              <button type="button" class="btn btn-sm btn-outline" data-fill-now-drug="${dr.id}">現在</button>
            </div>
          </div>`;
      })
      .join('');

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title"><span class="badge badge-scene">附表 5｜現場組</span> 新竹市消防局到院前輸血反應通知單</h2>
            <p class="card-subtitle">血品輸注後均應填寫本單，於到院後與接收醫院交接輸血反應與治療現況</p>
          </div>
          <button type="button" class="btn btn-sm btn-primary" data-export-single="form5">📄 匯出本表 PDF</button>
        </div>
        <div class="card-body">
          ${sharedMetaBanner(['caseNo', 'patientName', 'genderAge', 'patientId'])}

          <div class="check-grid mb-12">
            <label class="check-card ${!isYes ? 'checked' : ''}">
              <input type="radio" name="f5_hasReaction" value="no" ${!isYes ? 'checked' : ''}>
              <span class="check-card-text"><strong>輸血過程順利，無明顯不良反應（常規交接備查）</strong><small>完成下方簽章即可交付接收醫院</small></span>
            </label>
            <label class="check-card ${isYes ? 'checked-danger' : ''}">
              <input type="radio" name="f5_hasReaction" value="yes" ${isYes ? 'checked' : ''}>
              <span class="check-card-text"><strong>⚠️ 疑似出現輸血不良反應（啟動緊急處置與通報）</strong><small>立即停血換 0.9% NS、通報醫導並詳實記錄徵候與給藥</small></span>
            </label>
          </div>

          <div class="form-grid mb-12">
            <div class="field">
              <label>傷患血型</label>
              <select data-bind="form5.bloodType">
                ${['不詳', 'A', 'B', 'O', 'AB']
                  .map((bt) => `<option value="${bt}" ${f.bloodType === bt ? 'selected' : ''}>${bt}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label>過往輸血史</label>
              <select data-bind="form5.priorTransfusion">
                ${['不詳', '有', '無']
                  .map((p) => `<option value="${p}" ${f.priorTransfusion === p ? 'selected' : ''}>${p}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label>反應血袋號碼</label>
              <input type="text" value="${esc(f.bagBarcode || s.form6.barcode1)}" data-bind="form5.bagBarcode" placeholder="血袋號碼">
            </div>
            <div class="field">
              <label>反應血品名稱</label>
              <input type="text" value="${HSINCHU_CONFIG.bloodSpecFull}" readonly>
            </div>
          </div>

          <div class="form-grid mb-12">
            <div class="field">
              <label>開始輸血時間（24H）</label>
              ${renderTime24Input('data-bind="form5.startTime"', f.startTime || s.form4.bags[0].startTime, 'data-fill-now="form5.startTime"')}
            </div>
            <div class="field">
              <label>發生反應時間（24H）</label>
              ${renderTime24Input('data-bind="form5.onsetTime"', f.onsetTime, 'data-fill-now="form5.onsetTime"')}
            </div>
            <div class="field">
              <label>停止輸血時間（24H）</label>
              ${renderTime24Input('data-bind="form5.stopTime"', f.stopTime, 'data-fill-now="form5.stopTime"')}
            </div>
            <div class="field">
              <label>輸注已達量 (ml)</label>
              <input type="number" min="0" inputmode="numeric" value="${esc(f.infusedMl)}" data-bind="form5.infusedMl" placeholder="ml">
            </div>
          </div>

          <div class="${isYes ? '' : 'dimmed'}">
            <div class="section-heading">
              <span>一、生命徵象對比記錄</span>
              <button type="button" class="btn btn-sm btn-outline" id="btn-f5-copy-pre">帶入附表4輸血前基準值</button>
            </div>
            <div class="vitals-stage-list mb-12">${rxVitalsHtml}</div>

            <div class="section-heading">二、輸血不良反應臨床徵候（請勾選）</div>
            <div class="card" style="background:var(--slate-50);margin-bottom:12px;">
              <div class="card-body" style="padding:12px;">
                ${symptomGroupsHtml}
                <div style="margin-top:12px;padding-top:10px;border-top:1px dashed var(--slate-300);display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
                  <strong>是否建議由受血醫院血庫啟動輸血不良反應調查：</strong>
                  <label class="inline-check"><input type="radio" name="f5_recInv" value="是" ${f.recommendInvestigation === '是' ? 'checked' : ''}> 是</label>
                  <label class="inline-check"><input type="radio" name="f5_recInv" value="否" ${f.recommendInvestigation === '否' ? 'checked' : ''}> 否</label>
                </div>
              </div>
            </div>

            <div class="section-heading">三、現場急救處置與給藥記錄（院前自備藥物）</div>
            <div class="alert alert-danger">
              <label class="inline-check" style="margin-bottom:6px;">
                <input type="checkbox" data-bind-bool="form5.stopTransfusionDone" ${f.stopTransfusionDone ? 'checked' : ''}>
                <strong>【立即停止輸血】：關閉輸血套件閥門，更換全新輸液套，以 0.9% 生理食鹽水緩慢滴注維持靜脈通暢。</strong>
              </label><br>
              <label class="inline-check" style="margin-bottom:6px;">
                <input type="checkbox" data-bind-bool="form5.notifyMdDone" ${f.notifyMdDone ? 'checked' : ''}>
                <strong>【線上醫療指導通報】：通報線上醫導醫師（${esc(s.shared.medicalDirector || '請於共用欄填寫')}）取得處置醫囑。</strong>
              </label><br>
              <label class="inline-check">
                <input type="checkbox" data-bind-bool="form5.emergencyDrugsDone" ${f.emergencyDrugsDone ? 'checked' : ''}>
                <strong>【急救用藥處置】（依醫囑給予院前自備藥物）：</strong>
              </label>
            </div>

            <div class="mb-12">${drugRowsHtml}</div>
            <div class="field mb-12">
              <label>其他處置說明</label>
              <input type="text" value="${esc(f.otherTx)}" data-bind="form5.otherTx" placeholder="其他給藥或呼吸道/氧氣處置說明">
            </div>
          </div>

          <div class="section-heading">責任簽章與血庫收件調查簽認</div>
          <div class="form-grid-2 mb-12">
            <div class="field">
              <label>填表時間（24小時制）</label>
              ${renderDateTime24('form5.fillTime', f.fillTime)}
            </div>
            <div class="field">
              <label>血庫／急診收件時間（24H）</label>
              ${renderTime24Input('data-bind="form5.receiveTime"', f.receiveTime, 'data-fill-now="form5.receiveTime"')}
            </div>
          </div>

          <div class="sig-grid sig-grid-2x2">
            ${SignaturePadUI.renderSlotHtml({ key: 'f5_emtp', label: '出勤救護技術員簽章（EMT-P）' })}
            ${SignaturePadUI.renderSlotHtml({
              key: 'f5_md',
              label: '線上醫療指導醫師簽章（可產生遠端連結）',
              allowRemote: true,
              remoteRole: 'md_reaction'
            })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f5_erDoc', label: '受血醫院急診交接醫師簽章' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f5_receiver', label: '受血醫院收受點交簽認（收受血袋、紫頭管）' })}
          </div>
          ${returnToGuideBar(5)}
        </div>
      </div>
    `;
  }

  /* -------------------- 附表 6：到院前緊急輸血領血單（P.11 一式二聯） -------------------- */
  function renderForm6() {
    const el = document.getElementById('panel-form6');
    if (!el) return;
    const s = AppState.get();
    const f = s.form6;

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title"><span class="badge badge-pickup">附表 6｜領血組</span> 新竹市消防局到院前緊急輸血領血單（一式二聯）</h2>
            <p class="card-subtitle">優先使用供血醫院自備領血單；若醫院無自備領血單時使用本單（上聯供血醫院血庫留存、下聯受血醫院血庫留存並拍照存查 7 年）</p>
          </div>
          <button type="button" class="btn btn-sm btn-primary" data-export-single="form6">📄 匯出本表 PDF（雙聯）</button>
        </div>
        <div class="card-body">
          ${sharedMetaBanner([
            'date', 'caseNo', 'pickupUnit', 'supplyHospital', 'receiveHospital',
            'medicalDirector', 'patientName', 'genderAge', 'patientId'
          ])}

          <div class="note-subtle">
            <strong>診斷與血品規格：</strong>嚴重創傷大量出血／出血性休克｜<strong>${HSINCHU_CONFIG.bloodSpecFull}</strong>，anti-E,c,Mia 抗體篩檢陰性（如適用）。
          </div>

          <div class="check-grid mb-12">
            <label class="check-card ${f.authorizedCheck ? 'checked' : ''}">
              <input type="checkbox" data-bind-bool="form6.authorizedCheck" ${f.authorizedCheck ? 'checked' : ''}>
              <span class="check-card-text"><strong>符合啟動指標，經線上醫療指導醫師授權</strong><small>核對線上醫療指導醫師（${esc(s.shared.medicalDirector || '未填')}）已同意備血</small></span>
            </label>
          </div>

          <div class="section-heading">一、領用數量、血袋條碼與出庫/簽收時間</div>
          <div class="form-grid mb-12">
            <div class="field">
              <label>領用數量（單位，預設 2 單位）</label>
              <input type="number" min="1" max="4" inputmode="numeric" value="${esc(f.units)}" data-bind="form6.units">
            </div>
            <div class="field">
              <label>血袋號碼 Barcode ①（自動同步附表4、附表5）</label>
              <input type="text" value="${esc(f.barcode1)}" data-sync-barcode="1" placeholder="輸入第 1 袋條碼">
            </div>
            <div class="field">
              <label>血袋號碼 Barcode ②（自動同步附表4）</label>
              <input type="text" value="${esc(f.barcode2)}" data-sync-barcode="2" placeholder="輸入第 2 袋條碼">
            </div>
            <div class="field">
              <label>領血出庫時間（24H）</label>
              ${renderTime24Input('data-bind="form6.issueTime"', f.issueTime, 'data-fill-now="form6.issueTime"')}
            </div>
            <div class="field">
              <label>受血醫院簽收時間（24H）</label>
              ${renderTime24Input('data-bind="form6.receiveSignTime"', f.receiveSignTime, 'data-fill-now="form6.receiveSignTime"')}
            </div>
          </div>

          <div class="section-heading">二、供血出庫與受血交接四方簽章（匯出 PDF 自動帶入上下兩聯）</div>
          <div class="sig-grid sig-grid-2x2">
            ${SignaturePadUI.renderSlotHtml({ key: 'f6_supplyBank', label: '供血醫院急診／血庫簽收人簽章' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f6_pickupEmt', label: '出勤領血人員（EMT）簽章' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f6_receiveBank', label: '受血醫院急診／血庫簽收人簽章' })}
            ${SignaturePadUI.renderSlotHtml({ key: 'f6_sceneEmtp', label: '隨車輸血 EMT-P 簽章' })}
          </div>
          ${returnToGuideBar(2)}
        </div>
      </div>
    `;
  }

  function renderAll() {
    renderForm1();
    renderForm2();
    renderForm3();
    renderForm4();
    renderForm5();
    renderForm6();
  }

  // 設定深層路徑 helper
  function setPath(obj, path, value) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  // 讀取深層路徑 helper
  function getPath(obj, path) {
    return path.split('.').reduce((acc, k) => (acc ? acc[k] : ''), obj);
  }

  // 輸入事件（文字輸入不強制重繪整個表單，避免手機鍵盤跳掉！）
  document.addEventListener('input', (e) => {
    const t = e.target;
    const s = AppState.get();

    if (t.dataset.dtDate || t.dataset.dtTime) {
      const path = t.dataset.dtDate || t.dataset.dtTime;
      const cur = window.Time24.splitDateTime(getPath(s, path));
      const nextDate = t.dataset.dtDate ? t.value : cur.date;
      const nextTime = t.dataset.dtTime ? t.value : cur.time;
      setPath(s, path, window.Time24.combineDateTime(nextDate, nextTime));
      silentPersist();
      return;
    }

    if (t.dataset.bind) {
      setPath(s, t.dataset.bind, t.value);
      silentPersist();
      return;
    }
    if (t.dataset.f1Borrow) {
      s.form1.borrowed[t.dataset.f1Borrow] = t.value;
      silentPersist();
      return;
    }
    if (t.dataset.f1Return) {
      s.form1.returned[t.dataset.f1Return] = t.value;
      silentPersist();
      return;
    }
    if (t.dataset.f2Borrow) {
      s.form2.borrowed[t.dataset.f2Borrow] = t.value;
      silentPersist();
      return;
    }
    if (t.dataset.f2Return) {
      s.form2.returned[t.dataset.f2Return] = t.value;
      silentPersist();
      return;
    }
    if (t.dataset.syncBarcode) {
      const idx = Number(t.dataset.syncBarcode);
      if (idx === 1) {
        s.form6.barcode1 = t.value;
        s.form4.bags[0].barcode = t.value;
        if (!s.form5.bagBarcode) s.form5.bagBarcode = t.value;
      } else if (idx === 2) {
        s.form6.barcode2 = t.value;
        s.form4.bags[1].barcode = t.value;
      }
      // 同步頁面上其他同名 barcode 欄位
      document.querySelectorAll(`[data-sync-barcode="${idx}"]`).forEach((inp) => {
        if (inp !== t) inp.value = t.value;
      });
      silentPersist();
      return;
    }
    if (t.dataset.form6Field) {
      s.form6[t.dataset.form6Field] = t.value;
      silentPersist();
      return;
    }
    if (t.dataset.f4Bag) {
      const [idx, field] = t.dataset.f4Bag.split('.');
      s.form4.bags[Number(idx)][field] = t.value;
      if (idx === '0' && field === 'startTime' && !s.form5.startTime) {
        s.form5.startTime = t.value;
      }
      silentPersist();
      return;
    }
    if (t.dataset.f4Vfield) {
      const [stId, field] = t.dataset.f4Vfield.split('.');
      s.form4.vitals[stId][field] = t.value;
      silentPersist();
      return;
    }
    if (t.dataset.f5Vfield) {
      const [stId, field] = t.dataset.f5Vfield.split('.');
      s.form5.vitals[stId][field] = t.value;
      silentPersist();
      return;
    }
    if (t.dataset.f5DrugTime) {
      s.form5.drugs[t.dataset.f5DrugTime].time = t.value;
      silentPersist();
      return;
    }
  });

  // 勾選/單選/下拉事件（立即重繪以更新高亮與條件鎖定）
  document.addEventListener('change', (e) => {
    const t = e.target;
    const s = AppState.get();

    if (t.dataset.dtDate || t.dataset.dtTime) {
      const path = t.dataset.dtDate || t.dataset.dtTime;
      const cur = window.Time24.splitDateTime(getPath(s, path));
      const nextDate = t.dataset.dtDate ? t.value : cur.date;
      const nextTime = t.dataset.dtTime ? window.Time24.normalizeOnBlur(t.value) : cur.time;
      setPath(s, path, window.Time24.combineDateTime(nextDate, nextTime));
      AppState.save();
      return;
    }

    if (t.dataset.bindBool) {
      setPath(s, t.dataset.bindBool, t.checked);
      AppState.save();
      return;
    }
    if (t.name === 'f3_consentType') {
      s.form3.consentType = t.value;
      if (!s.form3.explainTime) s.form3.explainTime = AppState.getNowDateTimeLocal();
      s.guide.preChecks.consentDone = true;
      s.form4.vitals.pre.checks.consent = true;
      AppState.save();
      return;
    }
    if (t.dataset.f4Mech) {
      s.form4.mechanisms[t.dataset.f4Mech] = t.checked;
      AppState.save();
      return;
    }
    if (t.dataset.f4Ind) {
      s.form4.indications[t.dataset.f4Ind] = t.checked;
      AppState.save();
      return;
    }
    if (t.dataset.f4BagTemp !== undefined) {
      s.form4.bags[Number(t.dataset.f4BagTemp)].tempOk = t.checked;
      AppState.save();
      return;
    }
    if (t.dataset.f4Vcheck) {
      const [stId, key] = t.dataset.f4Vcheck.split('.');
      s.form4.vitals[stId].checks[key] = t.checked;
      AppState.save();
      return;
    }
    if (t.name === 'f5_hasReaction') {
      s.form5.hasReaction = t.value;
      if (t.value === 'yes' && !s.form5.onsetTime) {
        s.form5.onsetTime = AppState.getNowTime();
      }
      AppState.save();
      return;
    }
    if (t.dataset.f5Sym) {
      s.form5.symptoms[t.dataset.f5Sym] = t.checked;
      AppState.save();
      return;
    }
    if (t.name === 'f5_recInv') {
      s.form5.recommendInvestigation = t.value;
      AppState.save();
      return;
    }
    if (t.dataset.f5DrugChk) {
      const id = t.dataset.f5DrugChk;
      s.form5.drugs[id].checked = t.checked;
      if (t.checked && !s.form5.drugs[id].time) {
        s.form5.drugs[id].time = AppState.getNowTime();
      }
      AppState.save();
      return;
    }
    if (t.tagName === 'SELECT' && t.dataset.bind) {
      setPath(s, t.dataset.bind, t.value);
      AppState.save();
    }
  });

  // 快捷按鈕點擊事件
  document.addEventListener('click', (e) => {
    const s = AppState.get();

    if (e.target.id === 'btn-f1-fill-return') {
      HSINCHU_CONFIG.equipmentItems.forEach((it) => {
        s.form1.returned[it.id] = s.form1.borrowed[it.id];
      });
      if (!s.form1.returnTime) s.form1.returnTime = AppState.getNowDateTimeLocal();
      AppState.save();
      window.showToast('已帶入全部領用器材為繳回數量，如有消耗品已用請再微調', 'success');
      return;
    }
    if (e.target.id === 'btn-f2-fill-return') {
      HSINCHU_CONFIG.drugItems.forEach((it) => {
        s.form2.returned[it.id] = s.form2.borrowed[it.id];
      });
      if (!s.form2.returnTime) s.form2.returnTime = AppState.getNowDateTimeLocal();
      AppState.save();
      window.showToast('已帶入全部領用藥物為未用繳回數量', 'success');
      return;
    }
    if (e.target.id === 'btn-f5-copy-pre') {
      const pre = s.form4.vitals.pre;
      s.form5.vitals.pre = {
        time: pre.time, sbp: pre.sbp, dbp: pre.dbp, hr: pre.hr, rr: pre.rr, spo2: pre.spo2, temp: pre.temp
      };
      AppState.save();
      window.showToast('已帶入附表 4 輸血前生命徵象基準值', 'success');
      return;
    }

    const nowBtn = e.target.closest('[data-fill-now]');
    if (nowBtn) {
      setPath(s, nowBtn.dataset.fillNow, AppState.getNowTime());
      AppState.save();
      return;
    }
    const nowDtBtn = e.target.closest('[data-fill-now-dt]');
    if (nowDtBtn) {
      setPath(s, nowDtBtn.dataset.fillNowDt, AppState.getNowDateTimeLocal());
      AppState.save();
      return;
    }
    const nowBag = e.target.closest('[data-fill-now-bag]');
    if (nowBag) {
      const [idx, field] = nowBag.dataset.fillNowBag.split('.');
      s.form4.bags[Number(idx)][field] = AppState.getNowTime();
      AppState.save();
      return;
    }
    const nowV4 = e.target.closest('[data-fill-now-v4]');
    if (nowV4) {
      s.form4.vitals[nowV4.dataset.fillNowV4].time = AppState.getNowTime();
      AppState.save();
      return;
    }
    const nowV5 = e.target.closest('[data-fill-now-v5]');
    if (nowV5) {
      s.form5.vitals[nowV5.dataset.fillNowV5].time = AppState.getNowTime();
      AppState.save();
      return;
    }
    const nowDrug = e.target.closest('[data-fill-now-drug]');
    if (nowDrug) {
      const id = nowDrug.dataset.fillNowDrug;
      s.form5.drugs[id].time = AppState.getNowTime();
      s.form5.drugs[id].checked = true;
      AppState.save();
      return;
    }

    const exportBtn = e.target.closest('[data-export-single]');
    if (exportBtn) {
      window.PDFGenerator.exportSingleForm(exportBtn.dataset.exportSingle);
    }
  });

  function silentPersist() {
    try {
      localStorage.setItem('hsinchu_ems_transfusion_state_v1', JSON.stringify(AppState.get()));
    } catch (_) {}
  }

  window.FormsUI = { renderAll };
})();
