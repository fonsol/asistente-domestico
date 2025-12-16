import React, { useState, useEffect } from 'react';

interface Task {
  id: number;
  text: string;
  completed: boolean;
  createdAt: number;
}

const TodoList: React.FC = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [inputValue, setInputValue] = useState('');

  // Load from LocalStorage on mount
  useEffect(() => {
    const savedTasks = localStorage.getItem('app_tasks');
    if (savedTasks) {
      try {
        setTasks(JSON.parse(savedTasks));
      } catch (e) {
        console.error("Error loading tasks", e);
      }
    }
  }, []);

  // Save to LocalStorage whenever tasks change
  useEffect(() => {
    localStorage.setItem('app_tasks', JSON.stringify(tasks));
  }, [tasks]);

  const addTask = () => {
    if (!inputValue.trim()) return;
    const newTask: Task = {
      id: Date.now(),
      text: inputValue,
      completed: false,
      createdAt: Date.now(),
    };
    setTasks([newTask, ...tasks]);
    setInputValue('');
  };

  const toggleTask = (id: number) => {
    setTasks(tasks.map(task => 
      task.id === id ? { ...task, completed: !task.completed } : task
    ));
  };

  const deleteTask = (id: number) => {
    setTasks(tasks.filter(task => task.id !== id));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      addTask();
    }
  };

  const completedCount = tasks.filter(t => t.completed).length;
  const totalCount = tasks.length;
  const progress = totalCount === 0 ? 0 : (completedCount / totalCount) * 100;

  return (
    <div className="h-full flex flex-col p-4 bg-slate-50 overflow-hidden">
      <div className="flex justify-between items-end mb-4">
        <div>
           <h2 className="text-2xl font-serif text-emerald-800 font-bold">
            <i className="fas fa-check-square mr-2"></i> Lista de Tareas
          </h2>
          <p className="text-emerald-600 text-sm">Organiza tus proyectos y mantenimientos.</p>
        </div>
        <div className="text-right">
             <span className="text-3xl font-bold text-emerald-500">{Math.round(progress)}%</span>
             <span className="text-xs text-gray-500 block">Completado</span>
        </div>
      </div>

      {/* Input Area */}
      <div className="flex gap-2 mb-6">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Añadir nueva tarea (ej. 'Podar los rosales')..."
          className="flex-1 border-2 border-emerald-100 rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-400 text-gray-700 bg-white shadow-sm"
        />
        <button
          onClick={addTask}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl shadow-md transition"
        >
          <i className="fas fa-plus"></i>
        </button>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-emerald-100 rounded-full h-2.5 mb-6">
        <div 
            className="bg-emerald-500 h-2.5 rounded-full transition-all duration-500 ease-out" 
            style={{ width: `${progress}%` }}
        ></div>
      </div>

      {/* Task List */}
      <div className="flex-1 overflow-y-auto space-y-2 no-scrollbar pb-4">
        {tasks.length === 0 ? (
          <div className="text-center py-10 text-gray-400">
            <i className="fas fa-clipboard-list text-6xl mb-4 opacity-20"></i>
            <p>No tienes tareas pendientes.</p>
            <p className="text-sm">¡Añade una para empezar!</p>
          </div>
        ) : (
          tasks.map((task) => (
            <div
              key={task.id}
              className={`flex items-center p-4 bg-white rounded-xl border transition-all duration-200 group ${
                task.completed ? 'border-emerald-100 bg-emerald-50/50' : 'border-gray-100 shadow-sm hover:shadow-md'
              }`}
            >
              <button
                onClick={() => toggleTask(task.id)}
                className={`flex-shrink-0 w-6 h-6 rounded-full border-2 mr-4 flex items-center justify-center transition-colors ${
                  task.completed
                    ? 'bg-emerald-500 border-emerald-500 text-white'
                    : 'border-gray-300 text-transparent hover:border-emerald-400'
                }`}
              >
                <i className="fas fa-check text-xs"></i>
              </button>
              
              <div className="flex-1 min-w-0">
                <p 
                    className={`text-lg transition-all duration-200 truncate ${
                        task.completed ? 'text-gray-400 line-through decoration-emerald-300' : 'text-gray-800'
                    }`}
                >
                    {task.text}
                </p>
                <p className="text-[10px] text-gray-400">
                    {new Date(task.createdAt).toLocaleDateString()}
                </p>
              </div>

              <button
                onClick={() => deleteTask(task.id)}
                className="ml-3 text-gray-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100 p-2"
                title="Eliminar tarea"
              >
                <i className="fas fa-trash-alt"></i>
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default TodoList;