"""Flask integration tests. Run: python -m unittest discover -s tests -v"""
import tempfile
import unittest
from pathlib import Path
from app import create_app


class AttendanceManagerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.app = create_app({'TESTING':True,'DATABASE':str(Path(self.tmp.name)/'test.sqlite3'),
                               'SECRET_KEY':'test-only-key'})
        self.client = self.app.test_client()
        # Access a page to establish a CSRF session.
        self.client.get('/register')
        with self.client.session_transaction() as sess:
            self.csrf = sess['csrf']

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, path, data, method='post'):
        return getattr(self.client,method)(path,json=data,headers={'X-CSRF-Token':self.csrf})

    def register_student(self, name='Test Student', email='student@example.com', roll='2504920100561'):
        response=self.write('/register',{'name':name,'email':email,'roll_number':roll,'password':'strongpass987'})
        self.assertEqual(response.status_code,200,response.get_json())
        with self.client.session_transaction() as sess:
            self.csrf=sess['csrf']

    def make_admin(self):
        from werkzeug.security import generate_password_hash
        with self.app.app_context():
            from flask import g
            db = self.app.config['DATABASE']
            import sqlite3
            conn=sqlite3.connect(db)
            conn.execute("INSERT INTO users(name,email,roll_number,password_hash,role) VALUES (?,?,?,?,?)",
                         ('Admin User','admin@example.com',None,generate_password_hash('adminpass987'),'admin'))
            conn.commit();conn.close()
        response=self.write('/login',{'email':'admin@example.com','password':'adminpass987'})
        self.assertEqual(response.status_code,200,response.get_json())
        with self.client.session_transaction() as sess:
            self.csrf=sess['csrf']

    def test_registration_and_login(self):
        self.register_student()
        self.assertEqual(self.client.get('/api/me').json['role'],'student')
        self.assertEqual(self.write('/logout',{}).status_code,200)
        self.assertEqual(self.client.get('/dashboard').status_code,302)
        self.client.get('/login')
        with self.client.session_transaction() as sess:
            self.csrf=sess['csrf']
        response=self.write('/login',{'email':'student@example.com','password':'strongpass987'})
        self.assertEqual(response.status_code,200)

    def test_csrf_required(self):
        response=self.client.post('/register',json={'name':'Anyone'})
        self.assertEqual(response.status_code,400)

    def test_student_cannot_publish_notices(self):
        self.register_student()
        result=self.write('/api/announcements',{'title':'Fake college alert','body':'text','priority':'normal'})
        self.assertEqual(result.status_code,403)
        result=self.write('/api/subjects',{'name':'Philosophy','code':'PH','faculty':''})
        self.assertEqual(result.status_code,403)

    def test_admin_can_create_subject_and_notice(self):
        self.make_admin()
        self.assertEqual(self.write('/api/subjects',{'name':'Data Structures','code':'DSA','faculty':'Test Teacher'}).status_code,201)
        self.assertEqual(self.write('/api/announcements',{'title':'Demo notice','body':'Practice session','priority':'important'}).status_code,201)
        self.assertEqual(self.client.get('/api/subjects').json[0]['code'],'DSA')
        self.assertEqual(self.client.get('/api/announcements').json[0]['title'],'Demo notice')
        self.assertEqual(self.client.get('/api/admin/stats').json['subjects'],1)

    def test_assignments_tasks_and_attendance(self):
        self.make_admin()
        self.write('/api/subjects',{'name':'Python Programming','code':'PY','faculty':''})
        sid=self.client.get('/api/subjects').json[0]['id']
        self.write('/logout',{})
        self.client.get('/register')
        with self.client.session_transaction() as sess:self.csrf=sess['csrf']
        self.register_student()
        self.assertEqual(self.write('/api/assignments',{'title':'Lab report','subject_id':sid,'due_date':'2026-12-02','description':''}).status_code,201)
        self.assertEqual(self.write('/api/tasks',{'title':'Revise','due_date':'2026-12-01'}).status_code,201)
        self.assertEqual(self.write('/api/attendance',{'subject_id':sid,'attended':7,'total':9},'put').status_code,200)
        self.assertEqual(self.write('/api/attendance',{'subject_id':sid,'attended':10,'total':9},'put').status_code,400)
        self.assertEqual(self.client.get('/api/attendance').json[0]['attended'],7)
        item=self.client.get('/api/assignments').json[0]
        self.assertEqual(self.write(f"/api/assignments/{item['id']}",{'done':True},'patch').status_code,200)
        self.assertEqual(self.client.get('/api/assignments').json[0]['done'],1)

    def test_admin_can_create_student_assign_work_and_record_attendance(self):
        self.make_admin()
        self.assertEqual(self.write('/api/admin/students', {
            'name':'New Student','email':'newstudent@example.com','roll_number':'2504920100789',
            'branch':'CSE','semester':3,'password':'temporary123'
        }).status_code,201)
        self.write('/api/subjects',{'name':'Operating Systems','code':'OS','faculty':'Faculty'})
        sid=self.client.get('/api/subjects').json[0]['id']
        student=self.client.get('/api/admin/students').json[0]
        self.assertEqual(self.write('/api/admin/assignments',{
            'title':'OS Assignment','description':'Unit 1','due_date':'2026-12-10',
            'subject_id':sid,'student_id':student['id']
        }).status_code,201)
        self.assertEqual(self.write('/api/admin/attendance',{
            'student_id':student['id'],'subject_id':sid,'attended':8,'total':10
        }).status_code,200)
        self.assertEqual(self.write('/api/admin/tasks',{
            'student_id':student['id'],'title':'Bring lab file','due_date':'2026-12-05'
        }).status_code,201)
        records=self.client.get('/api/admin/records').json
        self.assertEqual(len(records['assignments']),1)
        self.assertEqual(records['attendance'][0]['attended'],8)
        self.assertEqual(len(records['tasks']),1)

    def test_student_cannot_read_admin_students(self):
        self.register_student()
        self.assertEqual(self.client.get('/api/admin/students').status_code,403)


if __name__ == '__main__':
    unittest.main()
