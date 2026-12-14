// GENERATED from design-previews/packages-client-v5.html (approved v5 preview) by the packages preview converter (14/12/2026).
// Sample data only, nothing is saved. When the backend phase starts, this screen is wired to real data.
/* eslint-disable */
// @ts-nocheck
// Screen b8: 9. Settings: General
export default function SettingsGeneralScreen() {
  return (
    <section className={"scr"} id={"b8"}> <header className={"ph pad"}><nav className={"bc"}><span>Account</span><svg className={"i"}><use href={"#i-chev"} /></svg><span>Settings</span></nav> <div className={"ph-r"}><div><h1>Settings<span className="dsc">Your package: everyone who opens Settings. Billing: the company Admin always; other users only if the Admin allows it.</span></h1></div></div> <nav className={"tabs"}><a href={"#"} className={"on"}>General</a><a href={"#"} data-go={"b6"}>Your package</a><a href={"#"} data-go={"b7"}>Billing</a></nav></header> <div className={"body pad"}> <div className={"flay"} style={{"gridTemplateColumns": "minmax(0px, 1fr)"}}><div className={"fcol"}> <section className={"card"}><div className={"fs-b"} style={{"display": "grid", "justifyItems": "center", "textAlign": "center", "gap": "8px", "padding": "48px 24px"}}> <span className={"ic2"} style={{"width": "44px", "height": "44px", "borderRadius": "12px", "display": "grid", "placeItems": "center", "background": "#EEF2F8", "color": "var(--navy)"}}><svg className={"i"}><use href={"#i-lock"} /></svg></span> <b style={{"color": "var(--navy)", "fontSize": "15px"}}>Only the Super Master can change these settings</b> <span className={"hlp"}>Ask the ARIONTRA team if something needs to change.</span> </div></section> </div> </div> </div> </section>
  );
}
