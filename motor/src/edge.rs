//! Edge plan topology only. No user data, permissions, effects or ranking scores.
use crate::json::Json;
pub fn plan(body: &Json) -> Result<Json, String> {
    if body.i64_at("versie") != Some(1) { return Err("Onbekend Edge-plancontract".into()); }
    let rows = match body.get("afhankelijkheden") {
        Some(Json::Arr(v)) if !v.is_empty() && v.len() <= 24 => v,
        _ => return Err("Een plan vereist 1 tot 24 stappen".into())
    };
    let mut dependencies = Vec::new();
    for (i, row) in rows.iter().enumerate() {
        let values = match row { Json::Arr(v) if v.len() <= 24 => v, _ => return Err("Ongeldige afhankelijkheden".into()) };
        let mut deps = Vec::new();
        for value in values {
            let n = match value { Json::Num(n) if n.is_finite() && *n >= 0.0 && n.fract() == 0.0 => *n as usize,
                _ => return Err("Ongeldige stapverwijzing".into()) };
            if n >= rows.len() || n == i || deps.contains(&n) { return Err("Ongeldige stapverwijzing".into()); }
            deps.push(n);
        }
        dependencies.push(deps);
    }
    let mut done = vec![false; rows.len()];
    let mut waves = Vec::new();
    while done.iter().any(|v| !v) {
        let wave: Vec<usize> = (0..rows.len()).filter(|&i| !done[i] && dependencies[i].iter().all(|&d| done[d])).collect();
        if wave.is_empty() { return Err("Het plan bevat een kringloop".into()); }
        for &i in &wave { done[i] = true; }
        waves.push(Json::Arr(wave.iter().map(|&i| Json::Num(i as f64)).collect()));
    }
    let mut result = Json::obj();
    result.set("versie", Json::Num(1.0)).set("golven", Json::Arr(waves));
    Ok(result)
}
#[cfg(test)]
mod tests {
    use super::*;
    fn run(s: &str) -> Result<Json,String> { plan(&crate::json::parse(s).unwrap()) }
    #[test] fn dependencies_not_risk_determine_order() {
        assert_eq!(run(r#"{"versie":1,"afhankelijkheden":[[],[0],[],[1,2]]}"#).unwrap().get("golven").unwrap().dump(), "[[0,2],[1],[3]]");
    }
    #[test] fn rejects_cycles_and_missing_steps() {
        for s in [r#"{"versie":1,"afhankelijkheden":[[1],[0]]}"#, r#"{"versie":1,"afhankelijkheden":[[2]]}"#, r#"{"versie":1,"afhankelijkheden":[[0]]}"#] { assert!(run(s).is_err()); }
    }
    #[test] fn rejects_invalid_contract() {
        for s in [r#"{"versie":2,"afhankelijkheden":[[]]}"#,r#"{"versie":1,"afhankelijkheden":[]}"#,r#"{"versie":1,"afhankelijkheden":[[],[0.5]]}"#] { assert!(run(s).is_err()); }
    }
}
