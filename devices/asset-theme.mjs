// One screen-only theme for Asset Management. Keep vendor marks, evidence tones,
// chart series, printed reports and data/access logic independent of this palette.
export const assetThemeStyles=String.raw`
@media screen {
#view .mdl-roster.triton-asset-theme {
  --asset-navy:#162d48;
  --asset-panel:#ffffff;
  --asset-soft:#f1f5fa;
  --asset-ink:#172e49;
  --asset-muted:#52677c;
  --asset-border:#aabed4;
  --asset-blue:#244c78;
  --asset-blue-hover:#183d66;
  --asset-focus:#1678b9;
  --asset-radius:12px;
  --asset-control-radius:8px;
  --asset-text:14px;
  font-family:Inter,"Segoe UI",sans-serif;
  font-size:var(--asset-text);
  line-height:1.45;
  background:var(--asset-navy);
}
#view .mdl-roster.triton-asset-theme .mdl-header h1 {
  font-size:clamp(25px,3vw,32px);font-weight:750;letter-spacing:-.025em;line-height:1.2;
}
#view .mdl-roster.triton-asset-theme .asset-sticky-controls {
  background:var(--asset-navy);gap:8px;
}
#view .mdl-roster.triton-asset-theme .asset-workspace-navigation {
  padding:0;border:0;background:transparent;flex-wrap:wrap;
}
#view .mdl-roster.triton-asset-theme :is(.asset-workspace-navigation button,.mdl-header .mdl-actions button,.equipment-view-switch button,.equipment-category-tabs button,.equipment-layout-toggle button) {
  background:var(--asset-blue);color:#fff;border:1px solid #6c90b0;border-radius:var(--asset-control-radius);
  font-family:inherit;font-size:13px;font-weight:650;line-height:1.35;min-height:42px;box-shadow:none;white-space:normal;
}
#view .mdl-roster.triton-asset-theme :is(.equipment-view-switch,.equipment-category-tabs,.equipment-layout-toggle) button[aria-pressed=true] {
  background:#e3effb;color:var(--asset-ink);border-color:#8cb6db;box-shadow:none;
}
/* Shared reading surfaces, including the results that used to feel like separate apps. */
#view .mdl-roster.triton-asset-theme :is(.workspace-task,.directory-card,.location-review-row,.equipment-quick-toolbar,.advanced-filter,.mdl-controls,.equipment-intel-row,.employee-result-card,.employee-card-identity,.employee-reports-panel,.employee-report-person,.rc-card,.rc-summary,.delta-panel,.purchase-panel,.life-report article,.life-details,.life-kpis button,.life-year,.it-panel,.intune-review-tile,.locations-admin,.branch-map-panel,.workspace-equipment-row,.it-sources .it-panel,.mdl-empty) {
  background:var(--asset-panel)!important;color:var(--asset-ink)!important;
  border:1px solid var(--asset-border)!important;border-radius:var(--asset-radius);
  box-shadow:0 2px 8px #102a4712!important;color-scheme:light;
}
#view .mdl-roster.triton-asset-theme :is(.workspace-task,.directory-card,.location-review-row,.employee-report-person,.equipment-intel-row,.intune-review-tile):hover {
  border-color:var(--asset-focus)!important;
}
#view .mdl-roster.triton-asset-theme :is(.workspace-task,.directory-card,.location-review-row,.equipment-quick-toolbar,.advanced-filter,.mdl-controls,.employee-result-card,.employee-card-identity,.employee-reports-panel,.employee-report-person,.rc-card,.rc-summary,.delta-panel,.purchase-panel,.life-report article,.life-details,.life-kpis button,.life-year,.it-panel,.intune-review-tile,.locations-admin,.branch-map-panel,.workspace-equipment-row,.it-sources .it-panel,.mdl-empty) :is(h2,h3,h4,h5,p,label,summary,dt,dd) {
  color:var(--asset-ink);line-height:1.45;
}
#view .mdl-roster.triton-asset-theme :is(.workspace-task strong,.employee-report-person strong,.equipment-quick-toolbar-head>strong,.equipment-intel-row .equipment-intel-specs strong,.equipment-intel-row .equipment-intel-identifiers strong,.equipment-intel-row .equipment-intel-assignment strong,.directory-card .location-heading b,.directory-card .location-info strong,.location-review-info strong,.intune-review-tile strong,.life-scale strong,.life-year-label) {
  color:var(--asset-ink);
}
#view .mdl-roster.triton-asset-theme :is(.workspace-task strong,.employee-report-person strong,.equipment-quick-toolbar-head>strong,.directory-card .location-info strong,.rc-card h3) {
  font-size:17px;font-weight:750;line-height:1.3;
}
#view .mdl-roster.triton-asset-theme :is(.workspace-task small,.employee-card-identity small,.employee-report-person small,.equipment-intel-row small:not(.asset-quick-note),.directory-card .branch-contact :is(.branch-address-line,.branch-manager-line,.branch-phone-line),.directory-card .location-heading span,.location-review-info span,.intune-review-tile small,.life-kpis small,.life-year small,.life-year-label,.branch-map-panel p) {
  color:var(--asset-muted);font-size:13px;line-height:1.4;
}
#view .mdl-roster.triton-asset-theme .equipment-intel-row .equipment-intel-assignment .mdl-person-link {
  color:var(--asset-blue);background:transparent;box-shadow:none;
}
#view .mdl-roster.triton-asset-theme .employee-card-identity .mdl-person-link{color:var(--asset-blue)}
#view .mdl-roster.triton-asset-theme .equipment-quick-toolbar-head{border-color:var(--asset-border)}
#view .mdl-roster.triton-asset-theme .equipment-intel-row :is(.equipment-intel-device,.equipment-intel-identifiers){border-color:var(--asset-border)}
#view .mdl-roster.triton-asset-theme .equipment-intel-row .equipment-intel-specs strong{font-size:15px}
#view .mdl-roster.triton-asset-theme .equipment-intel-row .employee-review-note{color:#8b3b07!important}
#view .mdl-roster.triton-asset-theme .equipment-intel-row .equipment-connection-unavailable{color:#8b3b07}
#view .mdl-roster.triton-asset-theme .equipment-intel-row .asset-quick-verification :is(summary,strong,.asset-quick-note){color:var(--asset-muted)!important}
#view .mdl-roster.triton-asset-theme .equipment-intel-row .asset-quick-verification-item{border-color:var(--asset-border)}
#view .mdl-roster.triton-asset-theme :is(.rc-evidence,.rc-decision,.rc-stats>div,.location-footer,.site-card,.life-scale,.life-scroll :is(td,th),.stock-kpi,.stock-branch-main,.stock-section-head,.stock-finder-summary,.stock-inline-devices,.stock-transfer,.stock-devices) {
  background:var(--asset-soft);color:var(--asset-ink);border-color:var(--asset-border);
}
#view .mdl-roster.triton-asset-theme .reconciliation-center .rc-evidence b{color:var(--asset-ink)}
#view .mdl-roster.triton-asset-theme .reconciliation-center .rc-evidence small{color:var(--asset-muted)!important}
#view .mdl-roster.triton-asset-theme .directory-card .site-count :is(strong,span,small),
#view .mdl-roster.triton-asset-theme .directory-card :is(.location-assignment-summary,.location-device-type,.location-other-devices),
#view .mdl-roster.triton-asset-theme .directory-card .location-footer button.branch-info-button {
  color:var(--asset-ink);background:transparent;
}
#view .mdl-roster.triton-asset-theme .directory-card .location-footer button.available-link{color:#176232}
#view .mdl-roster.triton-asset-theme .location-review-info small{color:#84550c}
#view .mdl-roster.triton-asset-theme .location-review-row{border-left:4px solid #d69a3d!important}
#view .mdl-roster.triton-asset-theme .directory-card .site-card{background:var(--asset-soft);border-color:var(--asset-border)}
#view .mdl-roster.triton-asset-theme .directory-card .site-card:hover{background:#e3effb}
#view .mdl-roster.triton-asset-theme .directory-card.is-location-selected{outline:3px solid var(--asset-focus);outline-offset:2px}
#view .mdl-roster.triton-asset-theme .branch-map-panel{padding:14px;margin:12px 0 18px}
#view .mdl-roster.triton-asset-theme .branch-map-viewport{border:1px solid var(--asset-border)}
#view .mdl-roster.triton-asset-theme .branch-map-panel p a{color:var(--asset-blue)}
#view .mdl-roster.triton-asset-theme .life-kpis strong{color:var(--asset-blue)}
#view .mdl-roster.triton-asset-theme .life-year .life-unpriced{color:#84550c}
#view .mdl-roster.triton-asset-theme .life-scale{background:repeating-linear-gradient(0deg,#dce4ee 0 1px,transparent 1px 35px);border-color:var(--asset-border)}
#view .mdl-roster.triton-asset-theme .life-scroll thead th{background:var(--asset-blue);color:white}
#view .mdl-roster.triton-asset-theme .life-scroll button:disabled{background:transparent;color:var(--asset-muted)}
#view .mdl-roster.triton-asset-theme .life-legend button{color:var(--asset-ink)}
#view .mdl-roster.triton-asset-theme .life-year:enabled:hover,#view .mdl-roster.triton-asset-theme .life-legend button:hover{background:#e3effb}
#view .mdl-roster.triton-asset-theme .intune-sync-health{color:var(--asset-muted)}
#view .mdl-roster.triton-asset-theme .intune-sync-health[data-tone=positive]{color:#176232}
#view .mdl-roster.triton-asset-theme .intune-sync-health[data-tone=attention]{color:#84550c}
/* Model browsing and audit research follow the same reading surfaces. */
#view .mdl-roster.triton-asset-theme :is(.equipment-drill,.equipment-model-card,.equipment-metric,.asset-history-accordion,.asset-history-metric,.asset-history-empty,.asset-audit-event) {
  background:var(--asset-panel)!important;color:var(--asset-ink)!important;border-color:var(--asset-border)!important;border-radius:var(--asset-radius);box-shadow:none!important;
}
#view .mdl-roster.triton-asset-theme :is(.equipment-model-info,.equipment-metric,.asset-history-accordion,.asset-history-metric,.asset-audit-event) :is(h2,h3,h4,p,small,strong,dt,dd){color:var(--asset-ink)}
#view .mdl-roster.triton-asset-theme :is(.equipment-model-info small,.equipment-warranty-stat small,.asset-history-row small,.asset-history-empty p){color:var(--asset-muted)}
#view .mdl-roster.triton-asset-theme .equipment-model-info .equipment-view-link{color:var(--asset-blue)}
#view .mdl-roster.triton-asset-theme :is(.equipment-metric.active strong,.equipment-warranty-stat.active b){color:#176232}
#view .mdl-roster.triton-asset-theme :is(.equipment-metric.expired strong,.equipment-warranty-stat.expired b){color:#a52730}
#view .mdl-roster.triton-asset-theme :is(.equipment-metric.unknown strong,.equipment-warranty-stat.unknown b){color:var(--asset-muted)}
#view .mdl-roster.triton-asset-theme .asset-history-accordion .asset-history-row{color:var(--asset-ink)}
#view .mdl-roster.triton-asset-theme .asset-history-accordion[open]>.asset-history-row{background:var(--asset-soft);border-color:var(--asset-border)}
#view .mdl-roster.triton-asset-theme .asset-history-empty{color:var(--asset-muted)!important}
#view .mdl-roster.triton-asset-theme dialog.recent-timeline{--recent-ink:var(--asset-ink);--recent-muted:var(--asset-muted);--recent-line:var(--asset-border);background:var(--asset-panel)!important;color:var(--asset-ink)!important;border-color:var(--asset-border)!important;color-scheme:light}
#view .mdl-roster.triton-asset-theme .recent-timeline>.recent-header{background:var(--asset-blue)!important;border-color:var(--asset-border)}
#view .mdl-roster.triton-asset-theme .recent-timeline>.recent-header :is(h2,p){color:white!important}
#view .mdl-roster.triton-asset-theme .recent-timeline :is(.recent-row,.recent-day){background:var(--asset-soft)!important;color:var(--asset-ink)!important;border-color:var(--asset-border)}
#view .mdl-roster.triton-asset-theme .recent-timeline :is(.recent-device-link,.recent-device-title,.recent-jump){color:var(--asset-blue)!important}
#view .mdl-roster.triton-asset-theme .recent-timeline .recent-open{background:var(--asset-blue)!important;border-color:var(--asset-blue)!important}
/* All research inputs look and behave alike. Preserve checkbox/date/file semantics. */
#view .mdl-roster.triton-asset-theme :is(input[type=search],input[type=text],input[type=date],input[type=number],input[type=email],select,textarea) {
  box-sizing:border-box;max-width:100%;min-width:0;min-height:44px;
  background:var(--asset-panel)!important;color:var(--asset-ink)!important;
  border:1px solid var(--asset-border)!important;border-radius:var(--asset-control-radius);
  font-family:inherit;font-size:14px;line-height:1.4;color-scheme:light;
}
#view .mdl-roster.triton-asset-theme :is(input,textarea)::placeholder{color:var(--asset-muted)!important;opacity:1}
#view .mdl-roster.triton-asset-theme .inventory-search:before,#view .mdl-roster.triton-asset-theme .inventory-search:after{border-color:var(--asset-blue);background-color:transparent}
#view .mdl-roster.triton-asset-theme .inventory-search:after{background-color:var(--asset-blue)}
#view .mdl-roster.triton-asset-theme :is(button,input,select,textarea,a):focus-visible {outline:2px solid var(--asset-focus);outline-offset:2px}
#view .mdl-roster.triton-asset-theme :is(.mdl-open,.employee-report-person button,.workspace-equipment-row button,.equipment-intel-row .mdl-device-actions button,.rc-actions button,.rc-decision button,.review-device-button,.location-actions button,.branch-map-tools button,.branch-map-info button,.life-tools button,.life-foot button,.it-panel .mdl-actions button,.purchase-panel>button,.asset-actions button) {
  background:var(--asset-blue)!important;color:white!important;border:1px solid var(--asset-blue)!important;
  border-radius:var(--asset-control-radius);min-height:40px;font-size:13px;font-weight:650;
  box-shadow:none;white-space:normal;
}
#view .mdl-roster.triton-asset-theme :is(.mdl-open,.employee-report-person button,.workspace-equipment-row button,.equipment-intel-row .mdl-device-actions button,.rc-actions button,.rc-decision button,.review-device-button,.location-actions button,.branch-map-tools button,.branch-map-info button,.life-tools button,.life-foot button,.it-panel .mdl-actions button,.purchase-panel>button,.asset-actions button):enabled:hover{background:var(--asset-blue-hover)!important}
#view .mdl-roster.triton-asset-theme :is(.rc-tabs,.rc-controls,.life-tools) button[aria-pressed=true] {
  background:var(--asset-blue)!important;color:white!important;border-color:var(--asset-blue)!important;
}
#view .mdl-roster.triton-asset-theme :is(.rc-tabs,.rc-controls) button{min-height:40px}
#view .mdl-roster.triton-asset-theme :is(.rc-card,.rc-summary,.rc-hero) button :is(span,strong,small){color:inherit!important}
#view .mdl-roster.triton-asset-theme .rc-warning{color:#8b3b07!important}
#view .mdl-roster.triton-asset-theme :is(.mdl-empty,.employee-report-result,.workspace-empty) {padding:12px;border-radius:var(--asset-control-radius);background:var(--asset-soft)!important;color:var(--asset-muted)!important;border:1px solid var(--asset-border);line-height:1.45}
#view .mdl-roster.triton-asset-theme .workspace-empty[hidden]{display:none!important}
/* Dialogs use the same blue heading/light research surface. Vendor evidence stays
   on its original dark chips; white marks and verified/unverified tones are intact. */
#view .mdl-roster.triton-asset-theme dialog.mdl-detail[open] {
  background:var(--asset-panel);color:var(--asset-ink);border:1px solid var(--asset-border);
  border-radius:var(--asset-radius);color-scheme:light;
}
#view .mdl-roster.triton-asset-theme dialog.mdl-detail>.mdl-detail-heading {
  background:var(--asset-blue);color:#fff;border-bottom:1px solid var(--asset-border);
}
#view .mdl-roster.triton-asset-theme dialog.mdl-detail>.mdl-detail-heading :is(h2,small,p,button){color:white}
#view .mdl-roster.triton-asset-theme dialog.mdl-detail>.mdl-detail-heading button{background:var(--asset-blue-hover);border:1px solid #9ebbd5;border-radius:var(--asset-control-radius);min-height:40px}
#view .mdl-roster.triton-asset-theme dialog.mdl-detail :is(.mdl-detail-body,.employee-quick-body,.stock-finder-body,.stock-finder-controls) {
  background:var(--asset-panel);color:var(--asset-ink);color-scheme:light;
}
#view .mdl-roster.triton-asset-theme dialog.mdl-detail :is(.employee-quick-body h3,.workspace-equipment-row strong,.stock-section-head h3,.stock-kpi strong,.stock-branch-info>strong,.stock-device-row strong) {color:var(--asset-ink)}
#view .mdl-roster.triton-asset-theme dialog.mdl-detail :is(.workspace-equipment-row small,.stock-finder-filters label,.stock-kpi span,.stock-kpi small,.stock-subtle,.stock-branch-info>small) {color:var(--asset-muted)}
#view .mdl-roster.triton-asset-theme dialog.stock-finder :is(.stock-finder-summary,.stock-kpi,.stock-branch-main,.stock-section-head,.stock-inline-devices,.stock-transfer,.stock-devices) {background:var(--asset-soft);border-color:var(--asset-border);color:var(--asset-ink);box-shadow:none}
#view .mdl-roster.triton-asset-theme dialog.stock-finder .stock-kpi strong{color:var(--asset-blue)}
#view .mdl-roster.triton-asset-theme dialog.stock-finder .stock-location-count{color:#176232}
#view .mdl-roster.triton-asset-theme dialog.stock-finder .stock-local-result{background:var(--asset-soft);border-color:var(--asset-border)}
#view .mdl-roster.triton-asset-theme dialog.stock-finder .stock-local-result.stock-positive{background:#e2f5e7;border-left-color:#44855c}
#view .mdl-roster.triton-asset-theme dialog.stock-finder .stock-local-result.stock-transfer-result{background:#fff1d4;border-left-color:#c58b2d}
#view .mdl-roster.triton-asset-theme dialog.stock-finder .stock-local-result :is(strong,p,small){color:var(--asset-ink)}
#view .mdl-roster.triton-asset-theme dialog.stock-finder button:not(.mdl-detail-heading button){background:var(--asset-blue);color:white;border-color:var(--asset-blue)}
#view .mdl-roster.triton-asset-theme dialog.mdl-detail .asset-pane :is(h3,dt,dd,p){color:var(--asset-ink)}
#view .mdl-roster.triton-asset-theme dialog.mdl-detail .asset-pane dt{color:var(--asset-muted)}
#view .mdl-roster.triton-asset-theme dialog.mdl-detail .asset-pane dl>div{border-color:var(--asset-border);border-radius:var(--asset-control-radius)}
#view .mdl-roster.triton-asset-theme .asset-quick-chip .asset-quick-label{color:var(--brand)}
#view .mdl-roster.triton-asset-theme .asset-quick-chip b{color:var(--state)}
#view .mdl-roster.triton-asset-theme .asset-quick-chip .asset-quick-note{color:#cfdaea!important}
@container(max-width:680px){
  #view .mdl-roster.triton-asset-theme .branch-map-panel{padding:9px}
  #view .mdl-roster.triton-asset-theme .branch-map-viewport{height:320px}
  #view .mdl-roster.triton-asset-theme :is(.workspace-task,.rc-card,.employee-report-person){border-radius:10px}
  #view .mdl-roster.triton-asset-theme :is(input[type=search],select,textarea){font-size:16px}
}
}
`;
