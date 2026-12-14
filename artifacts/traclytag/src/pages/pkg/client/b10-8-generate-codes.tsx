// GENERATED from design-previews/packages-client-v5.html (approved v5 preview) by the packages preview converter (14/12/2026).
// Sample data only, nothing is saved. When the backend phase starts, this screen is wired to real data.
/* eslint-disable */
// @ts-nocheck
// Screen b10: 8. Generate codes
export default function GenerateCodesScreen() {
  return (
    <section className={"scr"} id={"b10"}> <header className={"ph pad"}><nav className={"bc"}><span>Production</span><svg className={"i"}><use href={"#i-chev"} /></svg><span>Generate codes</span></nav> <div className={"ph-r"}><div><h1>Generate codes</h1></div> </div></header> <div className={"body pad"}> <div className={"flay"} style={{"gridTemplateColumns": "minmax(0px, 1fr)"}}><div className={"fcol"}> <section className={"card"}><div className={"fs-h"}><span className={"fs-n"}>1</span><div className={"fs-t"}><h3>Serialization request details</h3></div></div> <div className={"fs-b"}><div className={"grid2"}> <div className={"ff"}><span className={"fl"}>Product <i className={"rq"}>*</i></span><div className={"in trg"}><span>Shivcof syrup 100 ml</span><svg className={"i s"}><use href={"#i-down"} /></svg></div></div> <div className={"ff"}><span className={"fl"}>Batch no. <i className={"rq"}>*</i></span><div className={"in trg"}><span className={"mono"}>SC-2702-14</span><svg className={"i s"}><use href={"#i-down"} /></svg></div></div> <div className={"ff"}><span className={"fl"}>Quantity of codes <i className={"rq"}>*</i></span><div className={"in"}><input defaultValue={"5,000"} /></div></div> </div> <div className={"ph-a"} style={{"justifyContent": "flex-end", "marginTop": "18px"}}> <button className={"btn"} data-toast={"5,000 codes generated."}><svg className={"i s"}><use href={"#i-qr"} /></svg>Generate codes</button> </div></div></section> </div> </div> </div> </section>
  );
}
