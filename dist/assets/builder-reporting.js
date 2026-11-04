// Shared views of the same released lessons and saved work used by Student space.
window.BuilderReports = (() => {
  function courses(id=Ownership.studentId) {
    const directory = AdminData.read(), progress = CourseBuilder.completed(id);
    return CourseBuilder.visible().filter(c=>Ownership.enrolled(id).includes(c.id)).map(course => ({
      ...course,
      name: directory.courses.find(c => c.id === course.id).name,
      done: CourseBuilder.count(course,id),
      next: course.release.find(l => progress[l.id]?.revision !== l.revision) || course.release[0]
    }));
  }
  function activities(id) {
    if(!id)return Ownership.studentIds().flatMap(sid=>activities(sid));
    const progress = CourseBuilder.completed(id), reviews = Classroom.records(Classroom.keys.reviews);
    const student = Classroom.students.find(s => s.id === id);
    if (!student) return [];
    return courses(id).flatMap(course => course.release.flatMap((lesson, index) => {
      const submission = progress[lesson.id];
      if (submission?.revision !== lesson.revision || submission.course !== course.id) return [];
      const activityId = `builder:${id}:${course.id}:${lesson.id}:${lesson.revision}`;
      return [{id: activityId, student, course: course.id, step: index + 1,
        lesson: [lesson.title, lesson.goal], submission, review: reviews[activityId],
        builder: true, revision: lesson.revision,
        href: `/learn/?course=${course.id}&lesson=${encodeURIComponent(lesson.id)}`}];
    }));
  }
  return {courses, activities};
})();
