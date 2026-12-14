// GENERATED from design-previews/packages-client-v5.html (approved v5 preview) by the packages preview converter (14/12/2026).
// Sample data only, nothing is saved. When the backend phase starts, this screen is wired to real data.
/* eslint-disable */
// @ts-nocheck
// Screen b4: 7. Limit full
export default function LimitFullScreen() {
  return (
    <section className={"scr"} id={"b4"}> <header className={"ph pad"} style={{"position": "static", "boxShadow": "none"}}> <div className={"hero"}><div className={"ph-r"} style={{"alignItems": "flex-start"}}><div><span className={"eb"}>Master data</span><h1>Locations</h1><p>Your plants and warehouses.</p></div> <div className={"ph-a"}><button className={"btn"} disabled style={{"opacity": ".5", "cursor": "not-allowed"}} title={"Plant limit reached"}><svg className={"i s"}><use href={"#i-plus"} /></svg>Add location</button></div></div> <div className={"banner b-in"} style={{"marginTop": "16px"}}><svg className={"i"}><use href={"#i-info"} /></svg><span><b>1 of 1 plant used.</b> Your package allows 1 plant. Everything you have keeps working; to add another plant, contact ARIONTRA.</span><span className={"sp"} /><a href={"#"} data-go={"b6"}>Your package</a></div> </div> </header> <div className={"body pad"} style={{"paddingTop": "8px"}}> <div className={"tw"}><table> <thead><tr><th>Location</th><th>Address</th><th>Users</th><th /></tr></thead> <tbody><tr><td><div className={"nm"}><span className={"ini"}>VP</span><div><b>Vapi plant</b><span>Plant</span></div></div></td><td>Plot 214, GIDC Phase 2, Vapi</td><td className={"num"}>4</td><td className={"r"}><a href={"#"} data-toast={"Opens the existing Edit location page."}>Edit</a></td></tr></tbody> </table></div> </div> </section>
  );
}
