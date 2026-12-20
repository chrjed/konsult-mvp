# Genererar db/seed.sql. Kör: python3 scripts/gen_seed.py db/seed.sql
import json, sys
consultants = [
 (1,"Anna Lindqvist","Utvecklare",["TypeScript","React","Node.js"],100),
 (2,"Erik Johansson","Utvecklare",["Java","Kotlin","AWS"],100),
 (3,"Sara Nilsson","Arkitekt",["AWS","Azure","Kubernetes"],100),
 (4,"Johan Berg","Testare",["Playwright","Cypress","Java"],100),
 (5,"Maria Svensson","Projektledare",["Agil","SAFe"],80),
 (6,"Ahmed Karimi","Utvecklare",["Python","Azure","Data"],100),
 (7,"Lina Ek","UX-designer",["Figma","Användarresearch"],60),
 (8,"Oskar Holm","Utvecklare",["TypeScript","React","Python"],100),
 (9,"Fatima Ali","Dataingenjör",["Python","SQL","Databricks"],100),
 (10,"Nils Ström","Arkitekt",["Java","Azure","Integration"],100),
]
# (id, namn, status, start, slut, beskrivning)
projects = [
 (1,"Kundportal 2.0","confirmed","2026-11-02","2027-06-30","Ny självservice-portal för kunder: konto, ärenden och fakturor."),
 (2,"Dataplattform","confirmed","2026-09-01","2027-04-30","Gemensam dataplattform i Azure för rapportering och analys."),
 (3,"Molnmigrering","planned","2027-01-04","2027-03-31","Flytt av interna system från egen hall till AWS. Väntar på beslut."),
 (4,"Mobilapp-pilot","planned","2027-01-04","2027-04-30",None),
 (5,"Integrationsnav","confirmed","2027-01-04","2027-06-30","Central integrationsplattform mellan affärssystemen."),
 (6,"Intranät","confirmed","2026-03-02","2026-10-30","Nytt intranät. Avslutat, finns kvar som exempel."),
]
# (projekt, beror på projekt): Finish-to-Start
dependencies = [
 (1,6),  # Kundportal 2.0 startar efter att Intranät är klart: håller
 (3,2),  # Molnmigrering väntar på Dataplattform men startar före dess slut: krock (varning i Gantt)
]
# (konsult, projekt, från vecka, till vecka, pct)  veckor = 2027-WW
ranges = [
 (1,1,1,12,80),   # Anna: Kundportal hela perioden
 (1,5,3,4,40),    # Anna: + Integrationsnav v3-4 -> 120 bekräftat = OVERBOOKED
 (2,1,1,8,100),   # Erik: FULL v1-8, ledig v9-12
 (3,2,1,12,60),   # Sara: Dataplattform
 (3,3,1,8,60),    # Sara: + planerad Molnmigrering -> RISK v1-8
 (4,1,1,6,50),    # Johan: halvtid Kundportal v1-6, sedan bänk
 (5,1,1,6,40),    # Maria (80 %): Kundportal
 (5,1,7,7,60),    # Maria: extra bekräftat v7 -> 100/80 OVERBOOKED (deltid)
 (5,1,8,12,40),   # Maria: Kundportal
 (5,5,1,12,40),   # Maria: Integrationsnav -> FULL 80/80
 (5,4,5,6,20),    # Maria: + planerad pilot v5-6 -> RISK
 (6,2,1,12,100),  # Ahmed: FULL
 (6,3,9,10,30),   # Ahmed: + planerad -> RISK v9-10
 (7,4,1,12,60),   # Lina (60 %): planerad pilot -> FULL enbart planerat
 (7,1,10,11,20),  # Lina: + bekräftat v10-11 -> RISK (80 > 60)
 (8,1,1,4,50),    # Oskar: Kundportal
 (8,4,1,12,50),   # Oskar: planerad pilot
 (8,5,5,10,60),   # Oskar: Integrationsnav v5-10 -> v5-8 60 bekräftat + 50 planerat = RISK
 (8,1,9,10,60),   # Oskar: + Kundportal v9-10 -> 120 bekräftat = OVERBOOKED
 (9,2,9,12,40),   # Fatima: mest bänk, lite Dataplattform i slutet
 (10,5,5,12,100), # Nils: bänk v1-4, sedan Integrationsnav
 (10,3,7,8,40),   # Nils: + planerad Molnmigrering -> RISK v7-8
]
out = ["-- Seed-data för konsult-MVP. Genererad, 12 veckor: 2027-01 .. 2027-12.",
       "-- Kör efter schema.sql. Medvetna överbeläggningar beskrivs i CLAUDE.md.",
       "BEGIN;", "DELETE FROM allocation; DELETE FROM project_dependency; DELETE FROM project; DELETE FROM consultant;", ""]
q=lambda s:"'"+s.replace("'","''")+"'"
for c in consultants:
    out.append(f"INSERT INTO consultant (id, name, role, skills, capacity_pct) VALUES ({c[0]}, {q(c[1])}, {q(c[2])}, {q(json.dumps(c[3],ensure_ascii=False))}, {c[4]});")
out.append("")
for p in projects:
    desc = q(p[5]) if p[5] else "NULL"
    out.append(f"INSERT INTO project (id, name, status, start_date, end_date, description) VALUES ({p[0]}, {q(p[1])}, {q(p[2])}, '{p[3]}', '{p[4]}', {desc});")
out.append("")
for p,d in dependencies:
    out.append(f"INSERT INTO project_dependency (project_id, depends_on_id) VALUES ({p}, {d});")
out.append("")
i=1
seen=set()
for c,a,f,t,p in ranges:
    rows=[]
    for w in range(f,t+1):
        key=(c,a,w); assert key not in seen, key; seen.add(key)
        rows.append(f"({i}, {c}, {a}, '2027-{w:02d}', {p})"); i+=1
    out.append(f"-- konsult {c}, projekt {a}, v{f}-{t}, {p} %")
    out.append("INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES\n  "+",\n  ".join(rows)+";")
out += ["", "COMMIT;"]
open(sys.argv[1],"w").write("\n".join(out)+"\n")
