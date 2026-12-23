PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS schools(id TEXT PRIMARY KEY,name TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,curriculum INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,password_hash TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,platform_owner INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS students(school_id TEXT NOT NULL REFERENCES schools(id),id TEXT NOT NULL,name TEXT NOT NULL,PRIMARY KEY(school_id,id));
CREATE TABLE IF NOT EXISTS memberships(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),user_id TEXT NOT NULL REFERENCES users(id),role TEXT NOT NULL CHECK(role IN ('admin','teacher','parent','student','staff')),student_id TEXT,active INTEGER NOT NULL DEFAULT 1,UNIQUE(school_id,id),UNIQUE(school_id,user_id,role),FOREIGN KEY(school_id,student_id) REFERENCES students(school_id,id));
CREATE TABLE IF NOT EXISTS courses(school_id TEXT NOT NULL REFERENCES schools(id),id TEXT NOT NULL,title TEXT NOT NULL,licensed INTEGER NOT NULL DEFAULT 0,published INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(school_id,id));
CREATE TABLE IF NOT EXISTS lessons(school_id TEXT NOT NULL,id TEXT NOT NULL,course_id TEXT NOT NULL,title TEXT NOT NULL,explanation TEXT NOT NULL,starter TEXT NOT NULL,solution TEXT NOT NULL,PRIMARY KEY(school_id,id),FOREIGN KEY(school_id,course_id) REFERENCES courses(school_id,id));
CREATE TABLE IF NOT EXISTS enrolments(school_id TEXT NOT NULL,student_id TEXT NOT NULL,course_id TEXT NOT NULL,PRIMARY KEY(school_id,student_id,course_id),FOREIGN KEY(school_id,student_id) REFERENCES students(school_id,id),FOREIGN KEY(school_id,course_id) REFERENCES courses(school_id,id));
CREATE TABLE IF NOT EXISTS parent_children(school_id TEXT NOT NULL,member_id TEXT NOT NULL,student_id TEXT NOT NULL,PRIMARY KEY(school_id,member_id,student_id),FOREIGN KEY(school_id,member_id) REFERENCES memberships(school_id,id),FOREIGN KEY(school_id,student_id) REFERENCES students(school_id,id));
CREATE TABLE IF NOT EXISTS teacher_students(school_id TEXT NOT NULL,member_id TEXT NOT NULL,student_id TEXT NOT NULL,PRIMARY KEY(school_id,member_id,student_id),FOREIGN KEY(school_id,member_id) REFERENCES memberships(school_id,id),FOREIGN KEY(school_id,student_id) REFERENCES students(school_id,id));
CREATE TABLE IF NOT EXISTS teacher_courses(school_id TEXT NOT NULL,member_id TEXT NOT NULL,course_id TEXT NOT NULL,PRIMARY KEY(school_id,member_id,course_id),FOREIGN KEY(school_id,member_id) REFERENCES memberships(school_id,id),FOREIGN KEY(school_id,course_id) REFERENCES courses(school_id,id));
CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,school_id TEXT NOT NULL,student_id TEXT NOT NULL,lesson_id TEXT NOT NULL,attempt_no INTEGER NOT NULL,code TEXT NOT NULL,passed INTEGER NOT NULL,created_at TEXT NOT NULL,UNIQUE(school_id,student_id,lesson_id,attempt_no),UNIQUE(school_id,id),FOREIGN KEY(school_id,student_id) REFERENCES students(school_id,id),FOREIGN KEY(school_id,lesson_id) REFERENCES lessons(school_id,id));
CREATE TABLE IF NOT EXISTS reviews(school_id TEXT NOT NULL,attempt_id TEXT NOT NULL,teacher_member_id TEXT NOT NULL,feedback TEXT NOT NULL,version INTEGER NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(school_id,attempt_id),FOREIGN KEY(school_id,attempt_id) REFERENCES attempts(school_id,id),FOREIGN KEY(school_id,teacher_member_id) REFERENCES memberships(school_id,id));
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),member_id TEXT REFERENCES memberships(id),csrf TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,last_seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,school_id TEXT REFERENCES schools(id),actor_id TEXT NOT NULL REFERENCES users(id),action TEXT NOT NULL,target TEXT NOT NULL,created_at TEXT NOT NULL);
PRAGMA user_version = 1;
CREATE TABLE IF NOT EXISTS assignment_versions(member_id TEXT PRIMARY KEY REFERENCES memberships(id),version INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS subscriptions(school_id TEXT PRIMARY KEY REFERENCES schools(id),plan TEXT NOT NULL CHECK(plan IN ('starter','growth','scale','campus')),extra_teachers INTEGER NOT NULL DEFAULT 0 CHECK(extra_teachers BETWEEN 0 AND 1000),version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS course_versions(school_id TEXT NOT NULL,course_id TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(school_id,course_id),FOREIGN KEY(school_id,course_id) REFERENCES courses(school_id,id));
CREATE TABLE IF NOT EXISTS course_reviews(id TEXT PRIMARY KEY,school_id TEXT NOT NULL,course_id TEXT NOT NULL,course_version INTEGER NOT NULL,status TEXT NOT NULL CHECK(status IN ('pending','changes','approved')),requested_by TEXT NOT NULL REFERENCES memberships(id),request_note TEXT NOT NULL,requested_at TEXT NOT NULL,decided_by TEXT REFERENCES memberships(id),feedback TEXT,decided_at TEXT,FOREIGN KEY(school_id,course_id) REFERENCES courses(school_id,id));
CREATE TABLE IF NOT EXISTS notification_reads(school_id TEXT NOT NULL,member_id TEXT NOT NULL,event_id TEXT NOT NULL,read_at TEXT NOT NULL,PRIMARY KEY(school_id,member_id,event_id),FOREIGN KEY(school_id,member_id) REFERENCES memberships(school_id,id));
CREATE TABLE IF NOT EXISTS lesson_order(school_id TEXT NOT NULL,lesson_id TEXT NOT NULL,position INTEGER NOT NULL CHECK(position>=0),PRIMARY KEY(school_id,lesson_id),FOREIGN KEY(school_id,lesson_id) REFERENCES lessons(school_id,id));

CREATE TABLE IF NOT EXISTS scheduled_lessons(school_id TEXT NOT NULL,id TEXT NOT NULL,lesson_id TEXT NOT NULL,teacher_id TEXT NOT NULL,starts_at TEXT NOT NULL,ends_at TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','cancelled')),version INTEGER NOT NULL DEFAULT 1,created_by TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(school_id,id),FOREIGN KEY(school_id,lesson_id) REFERENCES lessons(school_id,id),FOREIGN KEY(school_id,teacher_id) REFERENCES memberships(school_id,id),FOREIGN KEY(school_id,created_by) REFERENCES memberships(school_id,id));
CREATE TABLE IF NOT EXISTS scheduled_students(school_id TEXT NOT NULL,session_id TEXT NOT NULL,student_id TEXT NOT NULL,PRIMARY KEY(school_id,session_id,student_id),FOREIGN KEY(school_id,session_id) REFERENCES scheduled_lessons(school_id,id),FOREIGN KEY(school_id,student_id) REFERENCES students(school_id,id));
CREATE INDEX IF NOT EXISTS scheduled_lessons_time ON scheduled_lessons(school_id,starts_at);

CREATE TABLE IF NOT EXISTS lesson_series(school_id TEXT NOT NULL,id TEXT NOT NULL,time_zone TEXT NOT NULL,session_count INTEGER NOT NULL CHECK(session_count BETWEEN 2 AND 24),created_by TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(school_id,id),FOREIGN KEY(school_id,created_by) REFERENCES memberships(school_id,id));
CREATE TABLE IF NOT EXISTS lesson_series_sessions(school_id TEXT NOT NULL,series_id TEXT NOT NULL,session_id TEXT NOT NULL,ordinal INTEGER NOT NULL,PRIMARY KEY(school_id,session_id),UNIQUE(school_id,series_id,ordinal),FOREIGN KEY(school_id,series_id) REFERENCES lesson_series(school_id,id),FOREIGN KEY(school_id,session_id) REFERENCES scheduled_lessons(school_id,id));

CREATE TABLE IF NOT EXISTS attendance(school_id TEXT NOT NULL,session_id TEXT NOT NULL,student_id TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('present','absent','unmarked')),version INTEGER NOT NULL,marked_by TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(school_id,session_id,student_id),FOREIGN KEY(school_id,session_id,student_id) REFERENCES scheduled_students(school_id,session_id,student_id),FOREIGN KEY(school_id,marked_by) REFERENCES memberships(school_id,id));

CREATE TABLE IF NOT EXISTS progress_snapshots(
 school_id TEXT NOT NULL,student_id TEXT NOT NULL,month TEXT NOT NULL,saved_at TEXT NOT NULL,report TEXT NOT NULL,
 PRIMARY KEY(school_id,student_id,month),FOREIGN KEY(school_id,student_id) REFERENCES students(school_id,id)
);

CREATE TABLE IF NOT EXISTS curriculum_imports(
 school_id TEXT NOT NULL,pack_id TEXT NOT NULL,pack_version INTEGER NOT NULL,course_id TEXT NOT NULL,
 PRIMARY KEY(school_id,pack_id,pack_version),UNIQUE(school_id,course_id),
 FOREIGN KEY(school_id,course_id) REFERENCES courses(school_id,id)
);

CREATE TABLE IF NOT EXISTS account_links(member_id TEXT PRIMARY KEY,school_id TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,purpose TEXT NOT NULL CHECK(purpose IN ('invite','reset')),expires_at INTEGER NOT NULL,FOREIGN KEY(school_id,member_id) REFERENCES memberships(school_id,id));

CREATE INDEX IF NOT EXISTS idx_invitation_audit ON audit(school_id,target,id) WHERE action IN ('complete-invite','issue-invite-link','revoke-invite');

CREATE TABLE IF NOT EXISTS lesson_formats(school_id TEXT NOT NULL,lesson_id TEXT NOT NULL,type TEXT NOT NULL CHECK(type IN ('coding','reading','video','audio','quiz','assignment')),config TEXT NOT NULL DEFAULT '{}',PRIMARY KEY(school_id,lesson_id),FOREIGN KEY(school_id,lesson_id) REFERENCES lessons(school_id,id));
CREATE TABLE IF NOT EXISTS assignment_completions(school_id TEXT NOT NULL,attempt_id TEXT NOT NULL,completed_at TEXT NOT NULL,PRIMARY KEY(school_id,attempt_id),FOREIGN KEY(school_id,attempt_id) REFERENCES attempts(school_id,id));

CREATE TABLE IF NOT EXISTS course_import_previews(id TEXT PRIMARY KEY,school_id TEXT NOT NULL REFERENCES schools(id),user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL,name TEXT NOT NULL,source BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS course_import_sources(school_id TEXT NOT NULL,course_id TEXT NOT NULL,name TEXT NOT NULL,source BLOB NOT NULL,PRIMARY KEY(school_id,course_id),FOREIGN KEY(school_id,course_id) REFERENCES courses(school_id,id));
