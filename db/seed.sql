-- Seed-data för konsult-MVP. Genererad, 12 veckor: 2027-01 .. 2027-12.
-- Kör efter schema.sql. Medvetna överbeläggningar beskrivs i CLAUDE.md.
BEGIN;
DELETE FROM allocation; DELETE FROM project_dependency; DELETE FROM project; DELETE FROM consultant;

INSERT INTO consultant (id, name, role, skills, capacity_pct) VALUES (1, 'Anna Lindqvist', 'Utvecklare', '["TypeScript", "React", "Node.js"]', 100);
INSERT INTO consultant (id, name, role, skills, capacity_pct) VALUES (2, 'Erik Johansson', 'Utvecklare', '["Java", "Kotlin", "AWS"]', 100);
INSERT INTO consultant (id, name, role, skills, capacity_pct) VALUES (3, 'Sara Nilsson', 'Arkitekt', '["AWS", "Azure", "Kubernetes"]', 100);
INSERT INTO consultant (id, name, role, skills, capacity_pct) VALUES (4, 'Johan Berg', 'Testare', '["Playwright", "Cypress", "Java"]', 100);
INSERT INTO consultant (id, name, role, skills, capacity_pct) VALUES (5, 'Maria Svensson', 'Projektledare', '["Agil", "SAFe"]', 80);
INSERT INTO consultant (id, name, role, skills, capacity_pct) VALUES (6, 'Ahmed Karimi', 'Utvecklare', '["Python", "Azure", "Data"]', 100);
INSERT INTO consultant (id, name, role, skills, capacity_pct) VALUES (7, 'Lina Ek', 'UX-designer', '["Figma", "Användarresearch"]', 60);
INSERT INTO consultant (id, name, role, skills, capacity_pct) VALUES (8, 'Oskar Holm', 'Utvecklare', '["TypeScript", "React", "Python"]', 100);
INSERT INTO consultant (id, name, role, skills, capacity_pct) VALUES (9, 'Fatima Ali', 'Dataingenjör', '["Python", "SQL", "Databricks"]', 100);
INSERT INTO consultant (id, name, role, skills, capacity_pct) VALUES (10, 'Nils Ström', 'Arkitekt', '["Java", "Azure", "Integration"]', 100);

INSERT INTO project (id, name, status, start_date, end_date, description) VALUES (1, 'Kundportal 2.0', 'confirmed', '2026-11-02', '2027-06-30', 'Ny självservice-portal för kunder: konto, ärenden och fakturor.');
INSERT INTO project (id, name, status, start_date, end_date, description) VALUES (2, 'Dataplattform', 'confirmed', '2026-09-01', '2027-04-30', 'Gemensam dataplattform i Azure för rapportering och analys.');
INSERT INTO project (id, name, status, start_date, end_date, description) VALUES (3, 'Molnmigrering', 'planned', '2027-01-04', '2027-03-31', 'Flytt av interna system från egen hall till AWS. Väntar på beslut.');
INSERT INTO project (id, name, status, start_date, end_date, description) VALUES (4, 'Mobilapp-pilot', 'planned', '2027-01-04', '2027-04-30', NULL);
INSERT INTO project (id, name, status, start_date, end_date, description) VALUES (5, 'Integrationsnav', 'confirmed', '2027-01-04', '2027-06-30', 'Central integrationsplattform mellan affärssystemen.');
INSERT INTO project (id, name, status, start_date, end_date, description) VALUES (6, 'Intranät', 'confirmed', '2026-03-02', '2026-10-30', 'Nytt intranät. Avslutat, finns kvar som exempel.');

INSERT INTO project_dependency (project_id, depends_on_id) VALUES (1, 6);
INSERT INTO project_dependency (project_id, depends_on_id) VALUES (3, 2);

-- konsult 1, projekt 1, v1-12, 80 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (1, 1, 1, '2027-01', 80),
  (2, 1, 1, '2027-02', 80),
  (3, 1, 1, '2027-03', 80),
  (4, 1, 1, '2027-04', 80),
  (5, 1, 1, '2027-05', 80),
  (6, 1, 1, '2027-06', 80),
  (7, 1, 1, '2027-07', 80),
  (8, 1, 1, '2027-08', 80),
  (9, 1, 1, '2027-09', 80),
  (10, 1, 1, '2027-10', 80),
  (11, 1, 1, '2027-11', 80),
  (12, 1, 1, '2027-12', 80);
-- konsult 1, projekt 5, v3-4, 40 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (13, 1, 5, '2027-03', 40),
  (14, 1, 5, '2027-04', 40);
-- konsult 2, projekt 1, v1-8, 100 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (15, 2, 1, '2027-01', 100),
  (16, 2, 1, '2027-02', 100),
  (17, 2, 1, '2027-03', 100),
  (18, 2, 1, '2027-04', 100),
  (19, 2, 1, '2027-05', 100),
  (20, 2, 1, '2027-06', 100),
  (21, 2, 1, '2027-07', 100),
  (22, 2, 1, '2027-08', 100);
-- konsult 3, projekt 2, v1-12, 60 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (23, 3, 2, '2027-01', 60),
  (24, 3, 2, '2027-02', 60),
  (25, 3, 2, '2027-03', 60),
  (26, 3, 2, '2027-04', 60),
  (27, 3, 2, '2027-05', 60),
  (28, 3, 2, '2027-06', 60),
  (29, 3, 2, '2027-07', 60),
  (30, 3, 2, '2027-08', 60),
  (31, 3, 2, '2027-09', 60),
  (32, 3, 2, '2027-10', 60),
  (33, 3, 2, '2027-11', 60),
  (34, 3, 2, '2027-12', 60);
-- konsult 3, projekt 3, v1-8, 60 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (35, 3, 3, '2027-01', 60),
  (36, 3, 3, '2027-02', 60),
  (37, 3, 3, '2027-03', 60),
  (38, 3, 3, '2027-04', 60),
  (39, 3, 3, '2027-05', 60),
  (40, 3, 3, '2027-06', 60),
  (41, 3, 3, '2027-07', 60),
  (42, 3, 3, '2027-08', 60);
-- konsult 4, projekt 1, v1-6, 50 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (43, 4, 1, '2027-01', 50),
  (44, 4, 1, '2027-02', 50),
  (45, 4, 1, '2027-03', 50),
  (46, 4, 1, '2027-04', 50),
  (47, 4, 1, '2027-05', 50),
  (48, 4, 1, '2027-06', 50);
-- konsult 5, projekt 1, v1-6, 40 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (49, 5, 1, '2027-01', 40),
  (50, 5, 1, '2027-02', 40),
  (51, 5, 1, '2027-03', 40),
  (52, 5, 1, '2027-04', 40),
  (53, 5, 1, '2027-05', 40),
  (54, 5, 1, '2027-06', 40);
-- konsult 5, projekt 1, v7-7, 60 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (55, 5, 1, '2027-07', 60);
-- konsult 5, projekt 1, v8-12, 40 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (56, 5, 1, '2027-08', 40),
  (57, 5, 1, '2027-09', 40),
  (58, 5, 1, '2027-10', 40),
  (59, 5, 1, '2027-11', 40),
  (60, 5, 1, '2027-12', 40);
-- konsult 5, projekt 5, v1-12, 40 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (61, 5, 5, '2027-01', 40),
  (62, 5, 5, '2027-02', 40),
  (63, 5, 5, '2027-03', 40),
  (64, 5, 5, '2027-04', 40),
  (65, 5, 5, '2027-05', 40),
  (66, 5, 5, '2027-06', 40),
  (67, 5, 5, '2027-07', 40),
  (68, 5, 5, '2027-08', 40),
  (69, 5, 5, '2027-09', 40),
  (70, 5, 5, '2027-10', 40),
  (71, 5, 5, '2027-11', 40),
  (72, 5, 5, '2027-12', 40);
-- konsult 5, projekt 4, v5-6, 20 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (73, 5, 4, '2027-05', 20),
  (74, 5, 4, '2027-06', 20);
-- konsult 6, projekt 2, v1-12, 100 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (75, 6, 2, '2027-01', 100),
  (76, 6, 2, '2027-02', 100),
  (77, 6, 2, '2027-03', 100),
  (78, 6, 2, '2027-04', 100),
  (79, 6, 2, '2027-05', 100),
  (80, 6, 2, '2027-06', 100),
  (81, 6, 2, '2027-07', 100),
  (82, 6, 2, '2027-08', 100),
  (83, 6, 2, '2027-09', 100),
  (84, 6, 2, '2027-10', 100),
  (85, 6, 2, '2027-11', 100),
  (86, 6, 2, '2027-12', 100);
-- konsult 6, projekt 3, v9-10, 30 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (87, 6, 3, '2027-09', 30),
  (88, 6, 3, '2027-10', 30);
-- konsult 7, projekt 4, v1-12, 60 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (89, 7, 4, '2027-01', 60),
  (90, 7, 4, '2027-02', 60),
  (91, 7, 4, '2027-03', 60),
  (92, 7, 4, '2027-04', 60),
  (93, 7, 4, '2027-05', 60),
  (94, 7, 4, '2027-06', 60),
  (95, 7, 4, '2027-07', 60),
  (96, 7, 4, '2027-08', 60),
  (97, 7, 4, '2027-09', 60),
  (98, 7, 4, '2027-10', 60),
  (99, 7, 4, '2027-11', 60),
  (100, 7, 4, '2027-12', 60);
-- konsult 7, projekt 1, v10-11, 20 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (101, 7, 1, '2027-10', 20),
  (102, 7, 1, '2027-11', 20);
-- konsult 8, projekt 1, v1-4, 50 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (103, 8, 1, '2027-01', 50),
  (104, 8, 1, '2027-02', 50),
  (105, 8, 1, '2027-03', 50),
  (106, 8, 1, '2027-04', 50);
-- konsult 8, projekt 4, v1-12, 50 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (107, 8, 4, '2027-01', 50),
  (108, 8, 4, '2027-02', 50),
  (109, 8, 4, '2027-03', 50),
  (110, 8, 4, '2027-04', 50),
  (111, 8, 4, '2027-05', 50),
  (112, 8, 4, '2027-06', 50),
  (113, 8, 4, '2027-07', 50),
  (114, 8, 4, '2027-08', 50),
  (115, 8, 4, '2027-09', 50),
  (116, 8, 4, '2027-10', 50),
  (117, 8, 4, '2027-11', 50),
  (118, 8, 4, '2027-12', 50);
-- konsult 8, projekt 5, v5-10, 60 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (119, 8, 5, '2027-05', 60),
  (120, 8, 5, '2027-06', 60),
  (121, 8, 5, '2027-07', 60),
  (122, 8, 5, '2027-08', 60),
  (123, 8, 5, '2027-09', 60),
  (124, 8, 5, '2027-10', 60);
-- konsult 8, projekt 1, v9-10, 60 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (125, 8, 1, '2027-09', 60),
  (126, 8, 1, '2027-10', 60);
-- konsult 9, projekt 2, v9-12, 40 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (127, 9, 2, '2027-09', 40),
  (128, 9, 2, '2027-10', 40),
  (129, 9, 2, '2027-11', 40),
  (130, 9, 2, '2027-12', 40);
-- konsult 10, projekt 5, v5-12, 100 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (131, 10, 5, '2027-05', 100),
  (132, 10, 5, '2027-06', 100),
  (133, 10, 5, '2027-07', 100),
  (134, 10, 5, '2027-08', 100),
  (135, 10, 5, '2027-09', 100),
  (136, 10, 5, '2027-10', 100),
  (137, 10, 5, '2027-11', 100),
  (138, 10, 5, '2027-12', 100);
-- konsult 10, projekt 3, v7-8, 40 %
INSERT INTO allocation (id, consultant_id, project_id, week, allocation_pct) VALUES
  (139, 10, 3, '2027-07', 40),
  (140, 10, 3, '2027-08', 40);

COMMIT;
