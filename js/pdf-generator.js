/* ==========================================================================
   正式 A4 表格 PDF 產生引擎（含電子簽名）
   將附表 1～附表 6 渲染為忠實對應原檔 P.6～P.11 之 A4 公文表格並轉出 PDF / Base64
   ========================================================================== */

(function () {
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function chk(bool) {
    return bool ? '☑' : '☐';
  }

  function fmtDateRoc(isoDate) {
    if (!isoDate) return '　　年　月　日';
    const [y, m, d] = isoDate.split('-');
    if (!y) return esc(isoDate);
    const roc = Number(y) - 1911;
    return `民國 ${roc > 0 ? roc : y} 年 ${m || ''} 月 ${d || ''} 日`;
  }

  function fmtDateAd(isoDate) {
    if (!isoDate) return '　　年　月　日';
    const [y, m, d] = isoDate.split('-');
    return `${y} 年 ${m || ''} 月 ${d || ''} 日`;
  }

  function fmtDateTime(dtStr) {
    if (!dtStr) return '　　年　月　日　時　分';
    const [dPart, tPart] = String(dtStr).replace(' ', 'T').split('T');
    if (!dPart) return esc(dtStr);
    const [y, m, d] = dPart.split('-');
    const [hh, mm] = (tPart || '').split(':');
    return `${y} 年 ${m || ''} 月 ${d || ''} 日 ${hh || '　'} 時 ${mm || '　'} 分`;
  }

  function fmtDateTimeRoc(dtStr) {
    if (!dtStr) return '民國　　年　月　日　時　分';
    const [dPart, tPart] = String(dtStr).replace(' ', 'T').split('T');
    const [y, m, d] = (dPart || '').split('-');
    const [hh, mm] = (tPart || '').split(':');
    const roc = Number(y) - 1911;
    return `民國 ${roc > 0 ? roc : y} 年 ${m || ''} 月 ${d || ''} 日 ${hh || '　'} 時 ${mm || '　'} 分`;
  }

  function sigImg(key, fallbackLine) {
    const sig = AppState.getSignature(key);
    if (sig && sig.dataUrl) {
      return `<img class="pdf-sig-img" src="${sig.dataUrl}" alt="sig">`;
    }
    return `<span class="pdf-sig-blank">${fallbackLine || '＿＿＿＿＿＿'}</span>`;
  }

  function genderCheckStr(g) {
    return `${chk(g === '男')}男 ${chk(g === '女')}女 ${chk(g === '無法判斷')}無法判斷`;
  }

  /* -------------------- 附表 1 A4 版面（P.6） -------------------- */
  function buildForm1Html(s) {
    const sh = s.shared;
    const f = s.form1;
    const rows = HSINCHU_CONFIG.equipmentItems
      .map(
        (it) => `
        <tr>
          <td style="text-align:center;">${it.no}</td>
          <td>${esc(it.name)}</td>
          <td style="text-align:center;">${esc(f.borrowed[it.id])}${it.unit}</td>
          <td style="text-align:center;">${f.returned[it.id] !== '' ? esc(f.returned[it.id]) + it.unit : ''}</td>
        </tr>`
      )
      .join('');

    return `
      <div class="pdf-page">
        <div class="pdf-form-tag">附表 1</div>
        <div class="pdf-title">新竹市消防局到院前輸血器材領用/繳回表</div>
        <div class="pdf-subtitle">（本表一式二份：出勤時攜帶領用，到院點交後一份由急診留存、一份由緊急救護科存查）</div>
        <table class="pdf-table">
          <tr>
            <td style="width:50%;"><strong>出勤案號：</strong>${esc(sh.caseNo)}</td>
            <td style="width:50%;"><strong>領血單位：</strong>${esc(sh.pickupUnit || sh.dispatchUnit)}</td>
          </tr>
          <tr>
            <td><strong>供血責任醫院：</strong>${esc(sh.supplyHospital)}</td>
            <td><strong>受血責任醫院：</strong>${esc(sh.receiveHospital)}</td>
          </tr>
        </table>
        <div class="pdf-section-title" style="text-align:center;">一、器材與耗材點交清單</div>
        <table class="pdf-table">
          <thead>
            <tr>
              <th style="width:50px;">項次</th>
              <th>醫材名稱</th>
              <th style="width:95px;">領用數量</th>
              <th style="width:95px;">繳回數量</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="pdf-section-title" style="text-align:center;margin-top:16px;">二、領用與繳回簽核認證</div>
        <table class="pdf-table pdf-fixed-table">
          <thead>
            <tr>
              <th style="width:50%;">出勤領用簽署</th>
              <th style="width:50%;">到院繳回簽署</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="vertical-align:top;padding:10px 12px;line-height:1.9;">
                <div>以上領用器材及血品經雙方審閱點交確認無誤</div>
                <div>領用時間：${fmtDateTime(f.borrowTime)}</div>
                <div class="pdf-sig-pair" style="margin-top:12px;"><span class="pdf-sig-label">領用人（領血EMT簽章）：</span><span class="pdf-sig-slot">${sigImg('f1_borrowEmt')}</span></div>
                <div class="pdf-sig-pair" style="margin-top:12px;"><span class="pdf-sig-label">供血醫院發放人簽章：</span><span class="pdf-sig-slot">${sigImg('f1_supplyIssuer')}</span></div>
              </td>
              <td style="vertical-align:top;padding:10px 12px;line-height:1.9;">
                <div>以上領用器材及血品經雙方審閱點交確認無誤</div>
                <div>繳回時間：${fmtDateTime(f.returnTime)}</div>
                <div class="pdf-sig-pair" style="margin-top:12px;"><span class="pdf-sig-label">繳回人（EMT簽章）：</span><span class="pdf-sig-slot">${sigImg('f1_returnEmt')}</span></div>
                <div class="pdf-sig-pair" style="margin-top:12px;"><span class="pdf-sig-label">受血／供血醫院驗收人簽章：</span><span class="pdf-sig-slot">${sigImg('f1_receiveChecker')}</span></div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  /* -------------------- 附表 2 A4 版面（P.7） -------------------- */
  function buildForm2Html(s) {
    const sh = s.shared;
    const f = s.form2;
    const rows = HSINCHU_CONFIG.drugItems
      .map(
        (it) => `
        <tr>
          <td style="text-align:center;">${it.no}</td>
          <td>${esc(it.ingredient)}</td>
          <td>${esc(it.name)}</td>
          <td style="text-align:center;">${esc(f.borrowed[it.id])}</td>
          <td style="text-align:center;">${esc(f.returned[it.id])}</td>
        </tr>`
      )
      .join('');

    return `
      <div class="pdf-page">
        <div class="pdf-form-tag">附表 2</div>
        <div class="pdf-title">新竹市消防局雙軌派遣藥物領用/繳回表</div>
        <div class="pdf-subtitle">（本表一式二份：出勤時攜帶領用，到院點交後一份由急診留存、一份由緊急救護科存查）</div>
        <table class="pdf-table">
          <tr>
            <td style="width:50%;"><strong>出勤案號：</strong>${esc(sh.caseNo)}</td>
            <td style="width:50%;"><strong>領血單位：</strong>${esc(sh.pickupUnit || sh.dispatchUnit)}</td>
          </tr>
          <tr>
            <td><strong>供血責任醫院：</strong>${esc(sh.supplyHospital)}</td>
            <td><strong>受血責任醫院：</strong>${esc(sh.receiveHospital)}</td>
          </tr>
        </table>
        <div class="pdf-section-title" style="text-align:center;">一、藥品點交清單</div>
        <table class="pdf-table">
          <thead>
            <tr>
              <th style="width:45px;">項次</th>
              <th style="width:155px;">藥品主成分</th>
              <th>藥品名</th>
              <th style="width:65px;">領用數量</th>
              <th style="width:65px;">繳回數量</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="pdf-section-title" style="text-align:center;margin-top:16px;">二、領用與繳回簽核認證</div>
        <table class="pdf-table pdf-fixed-table">
          <thead>
            <tr>
              <th style="width:50%;">出勤領用簽署</th>
              <th style="width:50%;">到院繳回簽署</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="vertical-align:top;padding:10px 12px;line-height:1.9;">
                <div>以上領用藥物經雙方審閱點交確認無誤</div>
                <div>領用時間：${fmtDateTime(f.borrowTime)}</div>
                <div class="pdf-sig-pair" style="margin-top:12px;"><span class="pdf-sig-label">領用人（出勤領血EMT簽章）：</span><span class="pdf-sig-slot">${sigImg('f2_borrowEmt')}</span></div>
                <div class="pdf-sig-pair" style="margin-top:12px;"><span class="pdf-sig-label">供血醫院發放人簽章：</span><span class="pdf-sig-slot">${sigImg('f2_supplyIssuer')}</span></div>
              </td>
              <td style="vertical-align:top;padding:10px 12px;line-height:1.9;">
                <div>以上領用藥物經雙方審閱點交確認無誤</div>
                <div>繳回時間：${fmtDateTime(f.returnTime)}</div>
                <div class="pdf-sig-pair" style="margin-top:12px;"><span class="pdf-sig-label">繳回人（EMT簽章）：</span><span class="pdf-sig-slot">${sigImg('f2_returnEmt')}</span></div>
                <div class="pdf-sig-pair" style="margin-top:12px;"><span class="pdf-sig-label">受血／供血醫院驗收人簽章：</span><span class="pdf-sig-slot">${sigImg('f2_receiveChecker')}</span></div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  /* -------------------- 附表 3 A4 版面（P.8） -------------------- */
  function buildForm3Html(s) {
    const sh = s.shared;
    const f = s.form3;
    const riskRows = HSINCHU_CONFIG.consentRiskTable
      .map(
        (r) => `
        <tr>
          <td style="text-align:center;font-weight:700;">${esc(r.type)}</td>
          <td>${esc(r.symptoms)}</td>
          <td style="text-align:center;">${esc(r.rate)}</td>
        </tr>`
      )
      .join('');

    return `
      <div class="pdf-page">
        <div class="pdf-form-tag">附表 3</div>
        <div class="pdf-title">新竹市消防局到院前輸血同意書</div>
        <div class="pdf-subtitle">（本同意書由執行救護員向傷患或家屬說明後簽署；意識不清且現場無家屬依緊急避難搶救，到院後補簽）</div>
        <div style="font-weight:700;margin-bottom:4px;">救護紀錄表案號：${esc(sh.caseNo)}</div>
        <table class="pdf-table">
          <tr>
            <td style="width:31%;">傷患姓名：${esc(sh.patientName)}</td>
            <td style="width:41%;">性別：${genderCheckStr(sh.patientGender)}</td>
            <td style="width:28%;">年齡：${esc(sh.patientAge)} 歲</td>
          </tr>
          <tr>
            <td>身分證字號：${esc(sh.patientId)}</td>
            <td>生日：${fmtDateAd(sh.patientBirthday)}</td>
            <td>診斷：嚴重創傷大量出血／出血性休克</td>
          </tr>
        </table>
        <div class="pdf-section-title">一、處置目的與效益：</div>
        <div style="margin:0 0 8px 14px;">
          傷患因外傷大量出血導致休克及生命危急，到院前即時輸注「${HSINCHU_CONFIG.bloodSpecFull}」，可迅速補充血容量並維持組織氧合，降低死亡率。<br>
          目前除生理食鹽水可暫時擴充血容外，無足以完全取代輸血攜氧之替代方案。
        </div>
        <div class="pdf-section-title">二、輸血可能發生之不良反應與發生機率：</div>
        <table class="pdf-table">
          <thead>
            <tr>
              <th style="width:155px;">不良反應種類</th>
              <th>常見臨床症狀表現</th>
              <th style="width:165px;">發生可能機率(文獻)</th>
            </tr>
          </thead>
          <tbody>${riskRows}</tbody>
        </table>
        <div class="pdf-section-title">三、知情同意確認與簽章宣告：</div>
        <div style="font-size:11.2px;line-height:1.65;">
          <div style="margin-bottom:5px;"><strong>【救護技術員/醫師說明宣告】</strong>：本救護技術員/線上醫療指導醫師已充分向傷患或家屬說明輸血之目的、效益、可能風險及不良反應處置措施。</div>
          <table class="pdf-table pdf-fixed-table" style="margin-bottom:6px;font-size:11px;">
            <tr>
              <td style="width:52%;">
                <div class="pdf-sig-pair">
                  <span class="pdf-sig-label">說明救護技術員（EMT-P簽名）：</span>
                  <span class="pdf-sig-slot">${sigImg('f3_emtp')}</span>
                </div>
              </td>
              <td style="width:48%;">說明時間：${fmtDateTimeRoc(f.explainTime)}</td>
            </tr>
            <tr>
              <td colspan="2">
                <div class="pdf-sig-pair">
                  <span class="pdf-sig-label">線上醫療指導醫師（${esc(sh.medicalDirector || '　　　')}）授權簽名：</span>
                  <span class="pdf-sig-slot">${sigImg('f3_md')}</span>
                </div>
              </td>
            </tr>
          </table>

          <table class="pdf-table pdf-fixed-table" style="margin-bottom:0;font-size:11px;">
            <tr>
              <td style="width:62%;">
                <div>${chk(f.consentType === 'patient')} <strong>【傷患本人簽名同意】</strong>：本人已獲充分說明，瞭解輸血治療之必要性、效益與風險，並同意接受到院前緊急輸血。</div>
                <div class="pdf-sig-pair" style="margin-top:4px;">
                  <span class="pdf-sig-label">立同意書人（傷患本人簽名）：</span>
                  <span class="pdf-sig-slot">${sigImg('f3_patient')}</span>
                </div>
              </td>
              <td style="width:38%;vertical-align:bottom;">聯絡電話：${esc(f.patientPhone || '＿＿＿＿＿＿＿＿')}</td>
            </tr>
            <tr>
              <td>
                <div>${chk(f.consentType === 'family')} <strong>【家屬/法定代理人代簽】</strong>：傷患因傷勢嚴重或手部受傷無法親簽，經說明後由在場家屬代為同意接受輸血。</div>
                <div class="pdf-sig-pair" style="margin-top:4px;">
                  <span class="pdf-sig-label">立同意書人（家屬簽名${f.familyName ? '：' + esc(f.familyName) : ''}）：</span>
                  <span class="pdf-sig-slot">${sigImg('f3_family')}</span>
                </div>
              </td>
              <td style="vertical-align:bottom;line-height:1.7;">
                與傷患之關係：${esc(f.familyRelation || '＿＿＿')}<br>
                聯絡電話：${esc(f.familyPhone || '＿＿＿＿＿＿＿＿')}
              </td>
            </tr>
            <tr>
              <td>
                <div>${chk(f.consentType === 'emergency')} <strong>【緊急危難逕行處置宣告（無家屬/意識不清）】</strong>：傷患意識不清且無家屬在場，生命瀕危確有緊急輸血適應症，依醫療法緊急救治規定先予實施輸血搶救，後續交由急診向家屬說明補簽。</div>
                <div class="pdf-sig-pair" style="margin-top:4px;">
                  <span class="pdf-sig-label">到院補簽（急診家屬/傷患${f.erMakeupName ? '：' + esc(f.erMakeupName) : ''}）：</span>
                  <span class="pdf-sig-slot">${sigImg('f3_erMakeup')}</span>
                </div>
              </td>
              <td style="vertical-align:bottom;line-height:1.7;">
                與傷患之關係：${esc(f.erMakeupRelation || '＿＿＿')}<br>
                補簽時間：${fmtDateTimeRoc(f.erMakeupTime)}
              </td>
            </tr>
          </table>
        </div>
      </div>
    `;
  }

  /* -------------------- 附表 4 A4 版面（P.9） -------------------- */
  function buildForm4Html(s) {
    const sh = s.shared;
    const f = s.form4;
    const ind = f.indications;

    const mechStr = HSINCHU_CONFIG.traumaMechanisms
      .map((m) => `${chk(f.mechanisms[m.id])}${m.label}${m.id === 'other' && f.mechanismOther ? '(' + esc(f.mechanismOther) + ')' : ''}`)
      .join(' ');

    const indStr = `${chk(ind.abcGe2)}ABC評分≧2(${chk(ind.sbp90)}SBP≦90 ${chk(ind.hr120)}HR≧120 ${chk(ind.penetrating)}穿透傷 ${chk(ind.fastPos)}FAST(+)) ${chk(ind.crushTrap)}壓砸夾困 ${chk(ind.siGe1)}SI≧1.0 ${chk(ind.mdOrder)}醫導醫囑`;

    const vitalRows = HSINCHU_CONFIG.treatmentStages
      .map((st) => {
        const v = f.vitals[st.id];
        const chkStr = st.checks
          .map((c) => {
            if (c.hasNum) {
              const num = c.key === 'bagFinished' ? v.bagFinishedNum : v.bagChangedNum;
              return `${chk(v.checks[c.key])}${c.prefix}${v.checks[c.key] ? esc(num) : '　'}${c.suffix}`;
            }
            return `${chk(v.checks[c.key])}${c.label}`;
          })
          .join(' ');
        return `
          <tr>
            <td style="text-align:center;font-weight:700;">${st.label}</td>
            <td style="text-align:center;">${esc(v.time)}</td>
            <td style="text-align:center;">${v.sbp || v.dbp ? `${esc(v.sbp)}/${esc(v.dbp)}` : '/'}</td>
            <td style="text-align:center;">${esc(v.hr)}</td>
            <td style="text-align:center;">${esc(v.rr)}</td>
            <td style="text-align:center;">${esc(v.spo2)}% / ${esc(v.temp)}℃</td>
            <td style="font-size:10.5px;">${chkStr}</td>
          </tr>`;
      })
      .join('');

    return `
      <div class="pdf-page">
        <div class="pdf-form-tag">附表 4</div>
        <div class="pdf-title">新竹市消防局到院前緊急輸血傷患治療紀錄表</div>
        <table class="pdf-table" style="margin-top:8px;">
          <tr>
            <td style="width:34%;">救護紀錄表案號：${esc(sh.caseNo)}</td>
            <td style="width:33%;">出勤分隊：${esc(sh.dispatchUnit)}</td>
            <td style="width:33%;">出勤日期：${fmtDateAd(sh.date)}</td>
          </tr>
          <tr>
            <td>傷患姓名：${esc(sh.patientName)}</td>
            <td>性別/年齡：${genderCheckStr(sh.patientGender)} / ${esc(sh.patientAge)} 歲</td>
            <td>身分證字號：${esc(sh.patientId)}</td>
          </tr>
          <tr>
            <td colspan="3">
              <div>外傷機轉：${mechStr}</div>
              <div style="margin-top:3px;">啟動指標：${indStr}</div>
            </td>
          </tr>
        </table>

        <div class="pdf-section-title">一、血品核對與輸注時序記錄（雙人核對 ＋ 輸血前抽取紫頭管 3ml 檢體）</div>
        <table class="pdf-table pdf-fixed-table" style="margin-bottom:8px;">
          <tr>
            <td style="width:50%;padding:6px 8px;">
              <div class="pdf-sig-pair">
                <span class="pdf-sig-label">第一核對人（輸血認證EMT-P${f.verifier1Name || sh.sceneEmtp ? '：' + esc(f.verifier1Name || sh.sceneEmtp) : ''}）：</span>
                <span class="pdf-sig-slot">${sigImg('f4_verifier1')}</span>
              </div>
            </td>
            <td style="width:50%;padding:6px 8px;">
              <div class="pdf-sig-pair">
                <span class="pdf-sig-label">第二核對人（EMT-2以上人員${f.verifier2Name || sh.pickupEmt ? '：' + esc(f.verifier2Name || sh.pickupEmt) : ''}）：</span>
                <span class="pdf-sig-slot">${sigImg('f4_verifier2')}</span>
              </div>
            </td>
          </tr>
          <tr>
            <td colspan="2" style="padding:5px 8px;">
              <strong>輸血前抽檢：</strong>${chk(f.purpleTube3ml)} 紫頭管 3 ml　　${chk(f.purpleTubeLabeled)} 紫頭管資料填寫
            </td>
          </tr>
        </table>
        <table class="pdf-table">
          <thead>
            <tr>
              <th style="width:60px;">序號</th>
              <th style="width:110px;">血品種類</th>
              <th>血袋號碼</th>
              <th style="width:110px;">溫控確認</th>
              <th style="width:130px;">起始/結束時間</th>
              <th style="width:80px;">輸注量(ml)</th>
            </tr>
          </thead>
          <tbody>
            ${f.bags
              .map(
                (b, i) => `
              <tr>
                <td style="text-align:center;">第 ${i + 1} 袋</td>
                <td style="text-align:center;">O+ LPR<br>(減白紅血球)</td>
                <td style="text-align:center;">${esc(b.barcode)}</td>
                <td style="text-align:center;">${chk(b.tempOk)}溫標合格<br>2~10℃</td>
                <td>起始：${esc(b.startTime)}<br>結束：${esc(b.endTime)}</td>
                <td style="text-align:right;">${esc(b.volumeMl)} ml</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>

        <div class="pdf-section-title">二、生命徵象監測與輸血處置記錄</div>
        <table class="pdf-table">
          <thead>
            <tr>
              <th style="width:86px;">監測階段</th>
              <th style="width:55px;">時間</th>
              <th style="width:68px;">血壓</th>
              <th style="width:45px;">心率</th>
              <th style="width:45px;">呼吸</th>
              <th style="width:92px;">SpO₂/體溫</th>
              <th>輸血處置/清單</th>
            </tr>
          </thead>
          <tbody>${vitalRows}</tbody>
        </table>

        <div class="pdf-section-title">三、受血醫院急診床邊交接與血品歸墊簽認</div>
        <table class="pdf-table">
          <tr>
            <td style="width:46%;vertical-align:top;line-height:1.8;">
              抵達受血醫院時間：${esc(f.arriveErTime || '　時　分')}<br>
              總輸注量：紅血球 ${esc(f.totalVolumeMl || '　　')} ml（${esc(f.totalUnits || '　')} 單位）<br>
              空血袋繳回：${esc(f.emptyBagsReturned || '　')} 個<br>
              備血檢體繳回：${chk(f.purpleTubeReturned)}紫頭管 3ml
            </td>
            <td style="width:54%;vertical-align:top;line-height:1.8;">
              <strong>未輸用血品處置（跨院共同血庫機制）：</strong><br>
              ${chk(f.unusedReturnChecked)} 溫控合格送交受血醫院驗收歸墊（${esc(f.unusedReturnUnits || '　')} 單位）<br>
              ${chk(f.unusedWasteChecked)} 院前非醫院端疏失報廢，消防局憑單據核銷（${esc(f.unusedWasteUnits || '　')} 單位）
            </td>
          </tr>
          <tr>
            <td style="text-align:center;padding:10px;">
              <div>出勤救護技術員簽章（EMT-P）：</div>
              <div style="margin-top:6px;">${sigImg('f4_emtp')}</div>
            </td>
            <td style="text-align:center;padding:10px;">
              <div>受血醫院急診交接醫護簽章：</div>
              <div style="margin-top:6px;">${sigImg('f4_erStaff')}</div>
            </td>
          </tr>
        </table>
      </div>
    `;
  }

  /* -------------------- 附表 5 A4 版面（P.10） -------------------- */
  function buildForm5Html(s) {
    const sh = s.shared;
    const f = s.form5;
    const vRows = HSINCHU_CONFIG.reactionVitalStages
      .map((st) => {
        const v = f.vitals[st.id];
        return `
          <tr>
            <td style="text-align:center;font-weight:700;">${st.label}</td>
            <td style="text-align:center;">${esc(v.time)}</td>
            <td style="text-align:center;">${v.sbp || v.dbp ? `${esc(v.sbp)}/${esc(v.dbp)}` : '/'}</td>
            <td style="text-align:center;">${esc(v.hr)} 次/分</td>
            <td style="text-align:center;">${esc(v.rr)} 次/分</td>
            <td style="text-align:center;">${esc(v.spo2)}% / ${esc(v.temp)}℃</td>
          </tr>`;
      })
      .join('');

    const symLines = HSINCHU_CONFIG.reactionSymptomGroups
      .map(
        (g) =>
          `<div><strong>【${g.group}】</strong>：${g.items.map((it) => `${chk(f.symptoms[it.id])}${it.label}`).join(' ')}</div>`
      )
      .join('');

    const drugLines = HSINCHU_CONFIG.reactionDrugs
      .map((dr) => {
        const d = f.drugs[dr.id] || {};
        return `<div style="margin-left:18px;">${chk(d.checked)} ${dr.label}　給藥時間：${esc(d.time || '＿＿＿＿')}</div>`;
      })
      .join('');

    return `
      <div class="pdf-page">
        <div class="pdf-form-tag">附表 5</div>
        <div class="pdf-title">新竹市消防局到院前輸血反應通知單</div>
        <div style="text-align:center;font-size:11px;margin-bottom:6px;">
          狀態：${f.hasReaction === 'yes' ? '☑ 疑似出現輸血不良反應' : '☑ 輸血過程順利，無明顯不良反應（常規交接備查）'}
        </div>
        <table class="pdf-table">
          <tr>
            <td style="width:32%;">救護紀錄表案號：${esc(sh.caseNo)}</td>
            <td style="width:40%;">性別/年齡：${genderCheckStr(sh.patientGender)} / ${esc(sh.patientAge)} 歲</td>
            <td style="width:28%;">身分證字號：${esc(sh.patientId)}</td>
          </tr>
          <tr>
            <td>傷患姓名：${esc(sh.patientName)}</td>
            <td>血型：${['A', 'B', 'O', 'AB', '不詳'].map((b) => `${chk(f.bloodType === b)}${b}`).join(' ')}</td>
            <td>過往輸血史：${['有', '無', '不詳'].map((p) => `${chk(f.priorTransfusion === p)}${p}`).join(' ')}</td>
          </tr>
          <tr>
            <td colspan="3">
              反應血品名稱：${HSINCHU_CONFIG.bloodSpecFull}<br>
              血袋號碼：${esc(f.bagBarcode || s.form6.barcode1)}
            </td>
          </tr>
          <tr><th colspan="3" style="text-align:left;">輸血時程</th></tr>
          <tr>
            <td colspan="3">
              開始輸血時間：${esc(f.startTime || s.form4.bags[0].startTime || '＿＿:＿＿')}　｜　
              發生反應時間：${esc(f.onsetTime || '＿＿:＿＿')}　｜　
              停止輸血時間：${esc(f.stopTime || '＿＿:＿＿')}　｜　
              輸注已達量：${esc(f.infusedMl || '＿＿')} ml
            </td>
          </tr>
        </table>

        <div class="pdf-section-title">一、生命徵象對比記錄</div>
        <table class="pdf-table">
          <thead>
            <tr>
              <th>監測階段</th><th>時間</th><th>血壓</th><th>心率</th><th>呼吸</th><th>SpO₂ / 體溫</th>
            </tr>
          </thead>
          <tbody>${vRows}</tbody>
        </table>

        <div class="pdf-section-title">二、輸血不良反應臨床徵候（請勾選）</div>
        <div style="font-size:11px;line-height:1.65;">${symLines}</div>
        <div style="text-align:center;font-weight:700;margin:6px 0;font-size:12.5px;">
          是否建議由受血醫院血庫啟動輸血不良反應調查：${chk(f.recommendInvestigation === '是')}是　${chk(f.recommendInvestigation === '否')}否
        </div>

        <div class="pdf-section-title">三、現場急救處置與給藥記錄（院前自備藥物）</div>
        <div style="font-size:11px;line-height:1.65;">
          <div>${chk(f.stopTransfusionDone)}【立即停止輸血】：關閉輸血套件閥門，更換全新輸液套，以0.9%生理食鹽水緩慢滴注維持靜脈通暢。</div>
          <div>${chk(f.notifyMdDone)}【線上醫療指導通報】：通報線上醫導醫師（醫師姓名：${esc(sh.medicalDirector || '＿＿＿＿')}）取得處置醫囑。</div>
          <div>${chk(f.emergencyDrugsDone)}【急救用藥處置】（依醫囑給予院前自備藥物）：</div>
          ${drugLines}
          <div style="margin-left:18px;">${chk(Boolean(f.otherTx))} 其他處置：${esc(f.otherTx || '＿＿＿＿＿＿＿＿＿＿＿＿＿＿')}</div>
        </div>

        <div class="pdf-section-title">【責任簽章與血庫收件調查簽認】</div>
        <table class="pdf-table pdf-fixed-table" style="font-size:11px;margin-bottom:0;">
          <tr>
            <td style="width:50%;">
              <div class="pdf-sig-pair">
                <span class="pdf-sig-label">出勤救護技術員簽章(EMT-P)：</span>
                <span class="pdf-sig-slot">${sigImg('f5_emtp')}</span>
              </div>
              <div style="margin-top:3px;color:#333;">填表時間：${fmtDateTime(f.fillTime)}</div>
            </td>
            <td style="width:50%;">
              <div class="pdf-sig-pair">
                <span class="pdf-sig-label">線上醫療指導醫師簽章：</span>
                <span class="pdf-sig-slot">${sigImg('f5_md')}</span>
              </div>
            </td>
          </tr>
          <tr>
            <td>
              <div class="pdf-sig-pair">
                <span class="pdf-sig-label">受血醫院急診交接醫師簽章：</span>
                <span class="pdf-sig-slot">${sigImg('f5_erDoc')}</span>
              </div>
            </td>
            <td>
              <div class="pdf-sig-pair">
                <span class="pdf-sig-label">受血醫院收受點交（血袋/紫頭管）：</span>
                <span class="pdf-sig-slot">${sigImg('f5_receiver')}</span>
              </div>
              <div style="margin-top:3px;color:#333;">收件時間：${esc(f.receiveTime || '＿＿:＿＿')}</div>
            </td>
          </tr>
        </table>
      </div>
    `;
  }

  /* -------------------- 附表 6 A4 版面（P.11 上下雙聯） -------------------- */
  function buildForm6SingleCopy(s, copyTitle) {
    const sh = s.shared;
    const f = s.form6;
    return `
      <div>
        <div class="pdf-form-tag">附表 6</div>
        <div class="pdf-title" style="font-size:16.5px;">新竹市消防局到院前緊急輸血領血單（${copyTitle}）</div>
        <div class="pdf-subtitle" style="margin-bottom:6px;">（優先使用供血醫院自備領血單；若醫院無自備領血單時使用本單，由 EMT 預填救護紀錄表單號核對出庫）</div>
        <table class="pdf-table" style="font-size:11px;margin-bottom:6px;">
          <tr>
            <td style="width:33%;">申請日期：${fmtDateAd(sh.date)}</td>
            <td style="width:34%;">救護紀錄表案號：${esc(sh.caseNo)}</td>
            <td style="width:33%;">領血分隊：${esc(sh.pickupUnit || sh.dispatchUnit)}</td>
          </tr>
          <tr>
            <td>供血責任醫院：${esc(sh.supplyHospital)}</td>
            <td>受血責任醫院：${esc(sh.receiveHospital)}</td>
            <td>線上醫療指導醫師：${esc(sh.medicalDirector)}</td>
          </tr>
          <tr>
            <td>傷病患姓名：${esc(sh.patientName)}</td>
            <td>性別：${genderCheckStr(sh.patientGender)} / 年齡：${esc(sh.patientAge)} 歲</td>
            <td>身分證字號：${esc(sh.patientId)}</td>
          </tr>
          <tr>
            <td colspan="3">初步診斷：嚴重創傷大量出血／出血性休克（${chk(f.authorizedCheck)} 符合啟動指標，經線上醫療指導醫師授權）</td>
          </tr>
        </table>
        <div style="font-size:11px;line-height:1.7;margin-bottom:6px;">
          <div>■ 領用血品規格：${HSINCHU_CONFIG.bloodSpecFull}，anti-E,c,Mia 抗體篩檢陰性（如適用）　數量：<strong>${esc(f.units)}</strong> 單位</div>
          <div>■ 血袋號碼（Barcode）：① <strong>${esc(f.barcode1 || '＿＿＿＿＿＿＿＿')}</strong>　② <strong>${esc(f.barcode2 || '＿＿＿＿＿＿＿＿')}</strong></div>
        </div>
        <table class="pdf-table pdf-fixed-table" style="font-size:11px;margin-bottom:0;">
          <tr>
            <td style="width:50%;">領血出庫時間：${esc(f.issueTime || '　時　分')}</td>
            <td style="width:50%;">受血醫院簽收時間：${esc(f.receiveSignTime || '　時　分')}</td>
          </tr>
          <tr>
            <td style="height:46px;">
              <div class="pdf-sig-pair">
                <span class="pdf-sig-label">供血醫院急診/血庫簽收人：</span>
                <span class="pdf-sig-slot">${sigImg('f6_supplyBank', '')}</span>
              </div>
            </td>
            <td>
              <div class="pdf-sig-pair">
                <span class="pdf-sig-label">出勤領血人員(EMT)簽章：</span>
                <span class="pdf-sig-slot">${sigImg('f6_pickupEmt', '')}</span>
              </div>
            </td>
          </tr>
          <tr>
            <td style="height:46px;">
              <div class="pdf-sig-pair">
                <span class="pdf-sig-label">受血醫院急診/血庫簽收人：</span>
                <span class="pdf-sig-slot">${sigImg('f6_receiveBank', '')}</span>
              </div>
            </td>
            <td>
              <div class="pdf-sig-pair">
                <span class="pdf-sig-label">隨車輸血EMT-P簽章：</span>
                <span class="pdf-sig-slot">${sigImg('f6_sceneEmtp', '')}</span>
              </div>
            </td>
          </tr>
        </table>
      </div>
    `;
  }

  function buildForm6Html(s) {
    return `
      <div class="pdf-page" style="padding-top:24px;padding-bottom:20px;">
        ${buildForm6SingleCopy(s, '供血醫院血庫留存聯')}
        <div class="pdf-dashed-divider"></div>
        ${buildForm6SingleCopy(s, '受血醫院血庫留存聯')}
      </div>
    `;
  }

  const BUILDERS = {
    form1: { title: '附表1_輸血器材領用繳回表', fn: buildForm1Html },
    form2: { title: '附表2_雙軌派遣藥物領用繳回表', fn: buildForm2Html },
    form3: { title: '附表3_到院前輸血同意書', fn: buildForm3Html },
    form4: { title: '附表4_傷患治療紀錄表', fn: buildForm4Html },
    form5: { title: '附表5_輸血反應通知單', fn: buildForm5Html },
    form6: { title: '附表6_緊急輸血領血單', fn: buildForm6Html }
  };

  async function renderPagesToJsPdf(formKeys) {
    if (!window.html2canvas || !window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('PDF 元件尚未載入完成（離線狀態請改用瀏覽器列印功能）');
    }

    const sandbox = document.getElementById('pdf-render-sandbox');
    const s = AppState.get();
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    for (let i = 0; i < formKeys.length; i++) {
      const key = formKeys[i];
      sandbox.innerHTML = BUILDERS[key].fn(s);
      const pageEl = sandbox.querySelector('.pdf-page');

      // 等待圖片載入完成
      const imgs = Array.from(pageEl.querySelectorAll('img'));
      await Promise.all(
        imgs.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((res) => {
                img.onload = res;
                img.onerror = res;
              })
        )
      );

      const canvas = await window.html2canvas(pageEl, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.92);
      const pdfWidth = 210;
      const pdfHeight = 297;
      const imgHeight = (canvas.height * pdfWidth) / canvas.width;

      if (i > 0) doc.addPage();
      if (imgHeight <= pdfHeight) {
        doc.addImage(imgData, 'JPEG', 0, 0, pdfWidth, imgHeight);
      } else {
        // 等比例微縮以確保單張附表完整落在一頁 A4 內
        const ratio = pdfHeight / imgHeight;
        const w = pdfWidth * ratio;
        const x = (pdfWidth - w) / 2;
        doc.addImage(imgData, 'JPEG', x, 0, w, pdfHeight);
      }
    }

    sandbox.innerHTML = '';
    return doc;
  }

  function makeFileName(suffix) {
    const sh = AppState.get().shared;
    const caseNo = (sh.caseNo || '未填案號').replace(/[^\w\u4e00-\u9fa5-]/g, '_');
    const date = (sh.date || AppState.getTodayISO()).replace(/-/g, '');
    return `新竹市消防局_到院前輸血_${suffix}_${caseNo}_${date}.pdf`;
  }

  async function exportSingleForm(formKey) {
    try {
      window.showToast(`正在產生 ${BUILDERS[formKey].title} PDF…`, 'info');
      const doc = await renderPagesToJsPdf([formKey]);
      const name = makeFileName(BUILDERS[formKey].title);
      doc.save(name);
      window.showToast(`已匯出 PDF：${name}`, 'success');
    } catch (err) {
      console.error(err);
      window.showToast(`PDF 匯出失敗：${err.message}`, 'error');
    }
  }

  async function exportAllForms() {
    try {
      if (AppState.getSyncMeta && AppState.getSyncMeta().activeCaseNo && window.CloudSync) {
        window.showToast('匯出前正在自動同步兩組最新資料與簽名…', 'info');
        await window.CloudSync.syncActiveCaseNow({ manual: false });
      }
      window.showToast('正在產生全套 6 份附表 PDF（含所有電子簽名），請稍候…', 'info');
      const keys = ['form1', 'form2', 'form3', 'form4', 'form5', 'form6'];
      const doc = await renderPagesToJsPdf(keys);
      const name = makeFileName('全套附表1至6');
      doc.save(name);
      window.showToast(`全套 PDF 匯出完成：${name}`, 'success');
    } catch (err) {
      console.error(err);
      window.showToast(`全套 PDF 匯出失敗：${err.message}`, 'error');
    }
  }

  async function buildFullPdfBase64() {
    const keys = ['form1', 'form2', 'form3', 'form4', 'form5', 'form6'];
    const doc = await renderPagesToJsPdf(keys);
    const dataUri = doc.output('datauristring');
    const base64 = dataUri.split(',')[1];
    return {
      fileName: makeFileName('全套附表1至6'),
      pdfBase64: base64
    };
  }

  window.PDFGenerator = {
    exportSingleForm,
    exportAllForms,
    buildFullPdfBase64
  };
})();
