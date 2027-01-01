'use strict';
const {stable}=require('./artifact');
function registryView(report) {
  const compact = subject => {
    const dimensions = {};
    for (const row of subject.dimensions) dimensions[row.id] = row.applicable
      ? {status:row.status,required:row.requirementCount,proven:row.provenCount,...(row.reason?{reason:row.reason}:{}),
        ...(row.configurationCoverage?{configurationCoverage:row.configurationCoverage}:{})}
      : {status:row.status,decision:row.decision,reason:row.reason};
    const {dimensions:ignored,...base} = subject;
    return {...base,dimensions};
  };
  return {...report,logicalApps:report.logicalApps.map(compact),screens:report.screens.map(compact)};
}

function serializeRegistry(report) {
  const value = stable(registryView(report));
  const entries = Object.entries(value);
  const lines = ['{'];
  entries.forEach(([key,item],index) => {
    const comma = index === entries.length-1 ? '' : ',';
    if (!Array.isArray(item)) lines.push(' ' + JSON.stringify(key) + ': ' + JSON.stringify(item) + comma);
    else {
      lines.push(' ' + JSON.stringify(key) + ': [');
      item.forEach((row,rowIndex) => lines.push('  ' + JSON.stringify(row) + (rowIndex===item.length-1?'':',')));
      lines.push(' ]' + comma);
    }
  });
  lines.push('}');
  return lines.join('\n') + '\n';
}

/* De uitvoeringsprojectie omvat apps, schermen en widgetscenario's. De
   eerste pilot projecteerde uitsluitend schermen; daardoor kon een werkelijk
   uitgevoerde app-signature wel integer zijn, maar nooit de selectiestatus van
   dezelfde run bereiken. Dit is alleen een projectie van reeds beoordeelde
   cellen en maakt zelf geen bewijs. */
function executionProjection(report) {
  const subjects=(report.logicalApps||[]).concat(report.screens||[]);
  return {
    scopedProofs:subjects.flatMap(subject=>subject.dimensions.flatMap(d=>d.scopedProofs||[]))
      .concat((report.widgetMaturity?.entries||[]).flatMap(widget=>widget.properties.flatMap(p=>p.scenarios.flatMap(s=>s.scopedProofs||[])))),
    configurationCoverage:subjects.flatMap(subject=>subject.dimensions.flatMap(d=>(d.configurationCoverage||[])
      .filter(matrix=>matrix.runs?.length).map(matrix=>({subjectId:subject.id,dimension:d.id,...matrix}))))
  };
}

module.exports={registryView,serializeRegistry,executionProjection};
