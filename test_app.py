"""Run with: python -m unittest"""
import os
import tempfile
import unittest

import app as disciplinex


class DeleteTaskTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        original = disciplinex.DB_NAME
        self.addCleanup(setattr, disciplinex, 'DB_NAME', original)
        disciplinex.DB_NAME = os.path.join(tmp.name, 'test.db')
        disciplinex.init_db()

    def sign_up(self, username):
        client = disciplinex.app.test_client()
        response = client.post('/api/auth/register', json={'username': username, 'password': 'secret123'})
        self.assertEqual(response.status_code, 201)
        return client

    def test_only_the_owner_can_delete_a_habit_and_its_history(self):
        owner, other = self.sign_up('owner'), self.sign_up('other')
        task_id = owner.get('/api/tasks').json[0]['id']
        owner.post('/api/completions/toggle', json={'task_id': task_id, 'date': '2026-12-25'})

        def history():
            return owner.get('/api/completions?month=2026-12').json

        self.assertEqual(other.delete(f'/api/tasks/{task_id}').status_code, 404)
        self.assertEqual(len(history()), 1)

        self.assertEqual(owner.delete(f'/api/tasks/{task_id}').status_code, 200)
        self.assertEqual(history(), [])


if __name__ == '__main__':
    unittest.main()
